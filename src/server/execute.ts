import "server-only";

import { and, count, eq, isNull, ne, sql } from "drizzle-orm";

import { can, confirmsOnRecord, type Action, type Actor, type Subject } from "@/domain/permissions";
import { splitAmount, SplitError } from "@/domain/split";
import {
  LIMITS,
  type Command,
  type Envelope,
  type Rejection,
  type SplitSpec,
} from "@/trip/commands";

import type { ActivityType } from "@/trip/snapshot";

import { db, type Transaction } from "./db/client";
import {
  activity,
  appliedCommand,
  device,
  expense,
  expenseShare,
  item,
  itemCheck,
  member,
  payment,
  plan,
  trip,
} from "./db/schema";
import { publish } from "./pubsub";
import { newToken } from "./secrets";

/** The command was understood and refused. Retrying it will not help. */
export class Rejected extends Error {
  constructor(readonly reason: Rejection) {
    super(reason);
    this.name = "Rejected";
  }
}

export type Outcome = { version: number; deleted: boolean };

type Context = { tx: Transaction; tripId: string; actor: Actor };
/** A handler returns the short label shown in the activity feed, if any. */
type Handler<T extends Command["type"]> = (
  ctx: Context,
  command: Extract<Command, { type: T }>,
) => Promise<string | null>;

/**
 * Applies one command for everyone in the trip.
 *
 * Commands on the same trip run one at a time: the transaction locks the trip
 * row first. That keeps every check below free of races, and trips are small
 * enough that the queueing is not noticeable.
 */
export async function execute(tripId: string, actor: Actor, envelope: Envelope): Promise<Outcome> {
  const outcome = await db().transaction(async (tx) => {
    const [locked] = await tx
      .select({ version: trip.version })
      .from(trip)
      .where(eq(trip.id, tripId))
      .for("update");
    if (!locked) throw new Rejected("not_found");

    // The actor was looked up before the lock; make sure they were not removed since.
    const [current] = await tx
      .select({ role: member.role })
      .from(member)
      .where(
        and(eq(member.id, actor.memberId), eq(member.tripId, tripId), isNull(member.removedAt)),
      );
    if (!current) throw new Rejected("forbidden");

    const fresh = await tx
      .insert(appliedCommand)
      .values({ id: envelope.id, tripId })
      .onConflictDoNothing()
      .returning({ id: appliedCommand.id });
    if (fresh.length === 0) return { version: locked.version, deleted: false };

    const ctx: Context = { tx, tripId, actor: { memberId: actor.memberId, role: current.role } };
    const { command } = envelope;
    const handler = handlers[command.type] as Handler<typeof command.type>;
    const subject = await handler(ctx, command);

    if (command.type === "trip.delete") return { version: locked.version + 1, deleted: true };

    const type = activityType(command, actor);
    await tx.insert(activity).values({ tripId, memberId: actor.memberId, type, subject });
    return { version: await bumpVersion(tx, tripId), deleted: false };
  });

  publish(tripId, outcome.version);
  return outcome;
}

/** Some commands read differently in the feed depending on what was in them. */
function activityType(command: Command, actor: Actor): ActivityType {
  if (command.type === "item.add" && command.items.length > 1) return "item.add_many";
  if (command.type === "member.remove" && command.memberId === actor.memberId)
    return "member.leave";
  return command.type;
}

export async function bumpVersion(tx: Transaction, tripId: string): Promise<number> {
  const [row] = await tx
    .update(trip)
    .set({ version: sql`${trip.version} + 1` })
    .where(eq(trip.id, tripId))
    .returning({ version: trip.version });
  return row!.version;
}

function authorize(ctx: Context, action: Action, subject?: Subject) {
  if (!can(ctx.actor, action, subject)) throw new Rejected("forbidden");
}

async function membersOf(ctx: Context) {
  return ctx.tx
    .select({
      id: member.id,
      nickname: member.nickname,
      role: member.role,
      removedAt: member.removedAt,
    })
    .from(member)
    .where(eq(member.tripId, ctx.tripId));
}

/** Every id must be a member of this trip. Removed members only count if `allowRemoved`. */
async function requireMembers(ctx: Context, ids: readonly string[], allowRemoved = false) {
  const members = await membersOf(ctx);
  const usable = new Set(
    members.filter((m) => allowRemoved || m.removedAt === null).map((m) => m.id),
  );
  if (!ids.every((id) => usable.has(id))) throw new Rejected("invalid");
}

async function findItem(ctx: Context, itemId: string) {
  const [row] = await ctx.tx
    .select()
    .from(item)
    .where(and(eq(item.id, itemId), eq(item.tripId, ctx.tripId)));
  if (!row) throw new Rejected("not_found");
  return row;
}

async function findPlan(ctx: Context, planId: string) {
  const [row] = await ctx.tx
    .select()
    .from(plan)
    .where(and(eq(plan.id, planId), eq(plan.tripId, ctx.tripId)));
  if (!row) throw new Rejected("not_found");
  return row;
}

async function findExpense(ctx: Context, expenseId: string) {
  const [row] = await ctx.tx
    .select()
    .from(expense)
    .where(and(eq(expense.id, expenseId), eq(expense.tripId, ctx.tripId)));
  if (!row) throw new Rejected("not_found");
  return row;
}

async function findPayment(ctx: Context, paymentId: string) {
  const [row] = await ctx.tx
    .select()
    .from(payment)
    .where(and(eq(payment.id, paymentId), eq(payment.tripId, ctx.tripId)));
  if (!row) throw new Rejected("not_found");
  return row;
}

function splitMembers(split: SplitSpec): string[] {
  switch (split.mode) {
    case "equal":
      return split.memberIds;
    case "weights":
      return split.weights.map((w) => w.memberId);
    case "exact":
      return split.amounts.map((a) => a.memberId);
  }
}

function sharesFor(amount: number, split: SplitSpec) {
  try {
    return splitAmount(amount, split);
  } catch (error) {
    if (error instanceof SplitError) throw new Rejected("split_invalid");
    throw error;
  }
}

async function writeShares(ctx: Context, expenseId: string, amount: number, split: SplitSpec) {
  const shares = sharesFor(amount, split);
  await ctx.tx.delete(expenseShare).where(eq(expenseShare.expenseId, expenseId));
  await ctx.tx.insert(expenseShare).values(shares.map((share) => ({ expenseId, ...share })));
}

/** Takes away a member's access. Their name stays on past expenses and payments. */
export async function endMembership(tx: Transaction, memberId: string) {
  await tx.update(member).set({ removedAt: new Date() }).where(eq(member.id, memberId));
  await tx.delete(device).where(eq(device.memberId, memberId));
  await tx.delete(itemCheck).where(eq(itemCheck.memberId, memberId));
  await tx.update(item).set({ assigneeId: null }).where(eq(item.assigneeId, memberId));
}

const handlers: { [T in Command["type"]]: Handler<T> } = {
  "trip.update": async (ctx, { details }) => {
    authorize(ctx, "trip.update");
    await ctx.tx.update(trip).set(details).where(eq(trip.id, ctx.tripId));
    return details.name;
  },

  "trip.delete": async (ctx) => {
    authorize(ctx, "trip.delete");
    await ctx.tx.delete(trip).where(eq(trip.id, ctx.tripId));
    return null;
  },

  "link.rotate": async (ctx) => {
    authorize(ctx, "link.rotate");
    await ctx.tx.update(trip).set({ shareToken: newToken() }).where(eq(trip.id, ctx.tripId));
    return null;
  },

  "member.rename": async (ctx, { memberId, nickname }) => {
    authorize(ctx, "member.rename", { memberIds: [memberId] });
    await requireMembers(ctx, [memberId]);
    const [taken] = await ctx.tx
      .select({ id: member.id })
      .from(member)
      .where(
        and(
          eq(member.tripId, ctx.tripId),
          isNull(member.removedAt),
          ne(member.id, memberId),
          sql`lower(${member.nickname}) = lower(${nickname})`,
        ),
      );
    if (taken) throw new Rejected("nickname_taken");
    await ctx.tx.update(member).set({ nickname }).where(eq(member.id, memberId));
    return nickname;
  },

  "member.remove": async (ctx, { memberId }) => {
    authorize(ctx, "member.remove", { memberIds: [memberId] });
    const target = (await membersOf(ctx)).find((m) => m.id === memberId && m.removedAt === null);
    if (!target) throw new Rejected("not_found");
    // The owner cannot be removed: every trip keeps exactly one.
    if (target.role === "owner") throw new Rejected("forbidden");

    await endMembership(ctx.tx, memberId);
    return target.nickname;
  },

  "item.add": async (ctx, { items }) => {
    authorize(ctx, "item.add");
    const [existing] = await ctx.tx
      .select({ total: count() })
      .from(item)
      .where(eq(item.tripId, ctx.tripId));
    if (existing!.total + items.length > LIMITS.items) throw new Rejected("limit_reached");

    await ctx.tx
      .insert(item)
      .values(items.map((row) => ({ ...row, tripId: ctx.tripId, createdBy: ctx.actor.memberId })))
      .onConflictDoNothing();
    return items.length === 1 ? items[0]!.text : String(items.length);
  },

  "item.update": async (ctx, { itemId, text, date, kind, assigneeId }) => {
    authorize(ctx, "item.update");
    await findItem(ctx, itemId);
    if (assigneeId) await requireMembers(ctx, [assigneeId]);
    await ctx.tx.update(item).set({ text, date, kind, assigneeId }).where(eq(item.id, itemId));
    return text;
  },

  "item.delete": async (ctx, { itemId }) => {
    const row = await findItem(ctx, itemId);
    authorize(ctx, "item.delete", { createdBy: row.createdBy });
    await ctx.tx.delete(item).where(eq(item.id, itemId));
    return row.text;
  },

  "item.check": async (ctx, { itemId, checked }) => {
    const row = await findItem(ctx, itemId);
    const key = { itemId, memberId: ctx.actor.memberId };
    if (checked) {
      await ctx.tx.insert(itemCheck).values(key).onConflictDoNothing();
    } else {
      await ctx.tx
        .delete(itemCheck)
        .where(and(eq(itemCheck.itemId, itemId), eq(itemCheck.memberId, key.memberId)));
    }
    return row.text;
  },

  "plan.add": async (ctx, { type: _, ...fields }) => {
    authorize(ctx, "plan.add");
    const [existing] = await ctx.tx
      .select({ total: count() })
      .from(plan)
      .where(eq(plan.tripId, ctx.tripId));
    if (existing!.total >= LIMITS.plans) throw new Rejected("limit_reached");
    const inserted = await ctx.tx
      .insert(plan)
      .values({ ...fields, tripId: ctx.tripId, createdBy: ctx.actor.memberId })
      .onConflictDoNothing()
      .returning({ id: plan.id });
    if (inserted.length === 0) throw new Rejected("invalid");
    return fields.title;
  },

  "plan.update": async (ctx, { type: _, planId, ...fields }) => {
    authorize(ctx, "plan.update");
    await findPlan(ctx, planId);
    await ctx.tx.update(plan).set(fields).where(eq(plan.id, planId));
    return fields.title;
  },

  "plan.delete": async (ctx, { planId }) => {
    const row = await findPlan(ctx, planId);
    authorize(ctx, "plan.delete", { createdBy: row.createdBy });
    await ctx.tx.delete(plan).where(eq(plan.id, planId));
    return row.title;
  },

  "expense.add": async (ctx, { id, label, amount, payerId, spentOn, split }) => {
    authorize(ctx, "expense.add");
    const [existing] = await ctx.tx
      .select({ total: count() })
      .from(expense)
      .where(eq(expense.tripId, ctx.tripId));
    if (existing!.total >= LIMITS.expenses) throw new Rejected("limit_reached");
    await requireMembers(ctx, [payerId, ...splitMembers(split)]);

    const inserted = await ctx.tx
      .insert(expense)
      .values({
        id,
        tripId: ctx.tripId,
        label,
        amount,
        payerId,
        spentOn,
        split,
        createdBy: ctx.actor.memberId,
      })
      .onConflictDoNothing()
      .returning({ id: expense.id });
    // The id belongs to an expense that already exists; leave that one alone.
    if (inserted.length === 0) throw new Rejected("invalid");
    await writeShares(ctx, id, amount, split);
    return label;
  },

  "expense.update": async (ctx, { expenseId, label, amount, payerId, spentOn, split }) => {
    const row = await findExpense(ctx, expenseId);
    authorize(ctx, "expense.update", { createdBy: row.createdBy, memberIds: [row.payerId] });
    // Members who left stay valid here so an old expense can still be corrected.
    await requireMembers(ctx, [payerId, ...splitMembers(split)], true);

    await ctx.tx
      .update(expense)
      .set({ label, amount, payerId, spentOn, split })
      .where(eq(expense.id, expenseId));
    await writeShares(ctx, expenseId, amount, split);
    return label;
  },

  "expense.delete": async (ctx, { expenseId }) => {
    const row = await findExpense(ctx, expenseId);
    authorize(ctx, "expense.delete", { createdBy: row.createdBy, memberIds: [row.payerId] });
    await ctx.tx.delete(expense).where(eq(expense.id, expenseId));
    return row.label;
  },

  "payment.record": async (ctx, { id, fromId, toId, amount }) => {
    if (fromId === toId) throw new Rejected("invalid");
    authorize(ctx, "payment.record", { memberIds: [fromId, toId] });
    await requireMembers(ctx, [fromId, toId], true);

    const [existing] = await ctx.tx
      .select({ total: count() })
      .from(payment)
      .where(eq(payment.tripId, ctx.tripId));
    if (existing!.total >= LIMITS.payments) throw new Rejected("limit_reached");

    const confirmed = confirmsOnRecord(ctx.actor, { fromId, toId });
    const inserted = await ctx.tx
      .insert(payment)
      .values({
        id,
        tripId: ctx.tripId,
        fromId,
        toId,
        amount,
        status: confirmed ? "confirmed" : "sent",
        createdBy: ctx.actor.memberId,
      })
      .onConflictDoNothing()
      .returning({ id: payment.id });
    if (inserted.length === 0) throw new Rejected("invalid");
    return String(amount);
  },

  "payment.confirm": async (ctx, { paymentId }) => {
    const row = await findPayment(ctx, paymentId);
    authorize(ctx, "payment.confirm", { memberIds: [row.toId] });
    await ctx.tx.update(payment).set({ status: "confirmed" }).where(eq(payment.id, paymentId));
    return String(row.amount);
  },

  "payment.delete": async (ctx, { paymentId }) => {
    const row = await findPayment(ctx, paymentId);
    authorize(ctx, "payment.delete", {
      createdBy: row.createdBy,
      memberIds: [row.fromId, row.toId],
    });
    await ctx.tx.delete(payment).where(eq(payment.id, paymentId));
    return String(row.amount);
  },
};

/** Used by the join flow, which is not a command because the joiner is not a member yet. */
export async function activeMemberCount(tx: Transaction, tripId: string): Promise<number> {
  const [row] = await tx
    .select({ total: count() })
    .from(member)
    .where(and(eq(member.tripId, tripId), isNull(member.removedAt)));
  return row!.total;
}
