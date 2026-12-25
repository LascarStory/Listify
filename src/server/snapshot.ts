import "server-only";

import { asc, desc, eq, inArray } from "drizzle-orm";

import type { Currency } from "@/domain/money";
import type { ActivityType, Snapshot } from "@/trip/snapshot";

import { isUuid, type TripActor } from "./actor";
import { db } from "./db/client";
import {
  activity,
  expense,
  expenseShare,
  item,
  itemCheck,
  member,
  payment,
  plan,
  trip,
} from "./db/schema";
import { env } from "./env";

const ACTIVITY_SHOWN = 50;

function groupBy<T, K>(rows: readonly T[], key: (row: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const row of rows) {
    const group = groups.get(key(row));
    if (group) group.push(row);
    else groups.set(key(row), [row]);
  }
  return groups;
}

export async function tripExists(tripId: string): Promise<boolean> {
  if (!isUuid(tripId)) return false;
  const [row] = await db().select({ id: trip.id }).from(trip).where(eq(trip.id, tripId));
  return row !== undefined;
}

export async function loadSnapshot(tripId: string, actor: TripActor): Promise<Snapshot | null> {
  const database = db();
  const [tripRow] = await database.select().from(trip).where(eq(trip.id, tripId));
  if (!tripRow) return null;

  const [members, items, plans, expenses, payments, recent] = await Promise.all([
    database.select().from(member).where(eq(member.tripId, tripId)).orderBy(asc(member.joinedAt)),
    database.select().from(item).where(eq(item.tripId, tripId)).orderBy(asc(item.position)),
    database.select().from(plan).where(eq(plan.tripId, tripId)).orderBy(asc(plan.createdAt)),
    database
      .select()
      .from(expense)
      .where(eq(expense.tripId, tripId))
      .orderBy(asc(expense.createdAt)),
    database
      .select()
      .from(payment)
      .where(eq(payment.tripId, tripId))
      .orderBy(asc(payment.createdAt)),
    database
      .select()
      .from(activity)
      .where(eq(activity.tripId, tripId))
      .orderBy(desc(activity.id))
      .limit(ACTIVITY_SHOWN),
  ]);

  const [checks, shares] = await Promise.all([
    items.length === 0
      ? []
      : database
          .select()
          .from(itemCheck)
          .where(
            inArray(
              itemCheck.itemId,
              items.map((row) => row.id),
            ),
          )
          .orderBy(asc(itemCheck.checkedAt)),
    expenses.length === 0
      ? []
      : database
          .select()
          .from(expenseShare)
          .where(
            inArray(
              expenseShare.expenseId,
              expenses.map((row) => row.id),
            ),
          ),
  ]);
  const checksByItem = groupBy(checks, (row) => row.itemId);
  const sharesByExpense = groupBy(shares, (row) => row.expenseId);

  return {
    trip: {
      id: tripRow.id,
      name: tripRow.name,
      startDate: tripRow.startDate,
      endDate: tripRow.endDate,
      currency: tripRow.currency as Currency,
      version: tripRow.version,
      shareToken: actor.role === "owner" ? tripRow.shareToken : null,
    },
    me: actor,
    features: { aiDraft: Boolean(env().ANTHROPIC_API_KEY) },
    members: members.map((row) => ({
      id: row.id,
      nickname: row.nickname,
      role: row.role,
      removed: row.removedAt !== null,
    })),
    items: items.map((row) => ({
      id: row.id,
      text: row.text,
      date: row.date,
      kind: row.kind,
      assigneeId: row.assigneeId,
      createdBy: row.createdBy,
      checkedBy: (checksByItem.get(row.id) ?? []).map((check) => check.memberId),
    })),
    plans: plans.map((row) => ({
      id: row.id,
      date: row.date,
      time: row.time,
      title: row.title,
      place: row.place,
      note: row.note,
      createdBy: row.createdBy,
    })),
    expenses: expenses.map((row) => ({
      id: row.id,
      label: row.label,
      amount: row.amount,
      payerId: row.payerId,
      spentOn: row.spentOn,
      split: row.split,
      shares: (sharesByExpense.get(row.id) ?? []).map(({ memberId, amount }) => ({
        memberId,
        amount,
      })),
      createdBy: row.createdBy,
      createdAt: row.createdAt.toISOString(),
    })),
    payments: payments.map((row) => ({
      id: row.id,
      fromId: row.fromId,
      toId: row.toId,
      amount: row.amount,
      status: row.status,
      createdBy: row.createdBy,
      createdAt: row.createdAt.toISOString(),
    })),
    activity: recent.map((row) => ({
      id: String(row.id),
      memberId: row.memberId,
      type: row.type as ActivityType,
      subject: row.subject,
      at: row.at.toISOString(),
    })),
  };
}
