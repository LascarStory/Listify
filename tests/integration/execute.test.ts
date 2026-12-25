import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import type { Actor } from "@/domain/permissions";
import { deleteAccount } from "@/server/account";
import { db } from "@/server/db/client";
import {
  appliedCommand,
  recovery,
  activity,
  expenseShare,
  itemCheck,
  member,
  payment,
  trip,
  user,
} from "@/server/db/schema";
import { execute, Rejected } from "@/server/execute";
import { readJson } from "@/server/http";
import { cleanUp } from "@/server/maintenance";
import { subscribe } from "@/server/pubsub";
import { loadSnapshot } from "@/server/snapshot";
import { createRecoveryToken, createTrip, joinTrip, redeemRecovery } from "@/server/trips";
import type { Command } from "@/trip/commands";

async function newTrip(guests: string[] = ["준호"]) {
  const owner = { id: randomUUID(), name: "민지", email: `${randomUUID()}@example.com` };
  await db().insert(user).values(owner);
  const tripId = await createTrip(owner, { name: "제주", startDate: null, endDate: null }, "KRW");
  const [row] = await db().select().from(trip).where(eq(trip.id, tripId));
  for (const nickname of guests) await joinTrip(row!.shareToken, nickname, null);

  const members = await db().select().from(member).where(eq(member.tripId, tripId));
  const actor = (nickname: string): Actor => {
    const found = members.find((m) => m.nickname === nickname)!;
    return { memberId: found.id, role: found.role };
  };
  return { tripId, shareToken: row!.shareToken, actor, id: (n: string) => actor(n).memberId };
}

const run = (tripId: string, actor: Actor, command: Command, id: string = randomUUID()) =>
  execute(tripId, actor, { id, command });

const version = async (tripId: string) =>
  (await db().select({ version: trip.version }).from(trip).where(eq(trip.id, tripId)))[0]!.version;

const rejectedWith = (reason: string) =>
  expect.objectContaining({ name: "Rejected", reason }) as unknown as Rejected;

describe("execute", () => {
  it("applies a command once however often it is sent", async () => {
    const t = await newTrip();
    const commandId = randomUUID();
    const add: Command = {
      type: "item.add",
      items: [{ id: randomUUID(), text: "여권", date: null, kind: "each" }],
    };

    const first = await run(t.tripId, t.actor("민지"), add, commandId);
    const second = await run(t.tripId, t.actor("민지"), add, commandId);

    expect(second.version).toBe(first.version);
    const feed = await db().select().from(activity).where(eq(activity.tripId, t.tripId));
    expect(feed.filter((row) => row.type === "item.add")).toHaveLength(1);
  });

  it("gives every command its own version, even when they arrive together", async () => {
    const t = await newTrip();
    const before = await version(t.tripId);
    const outcomes = await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        run(t.tripId, t.actor(index % 2 ? "민지" : "준호"), {
          type: "item.add",
          items: [{ id: randomUUID(), text: `항목 ${index}`, date: null, kind: "one" }],
        }),
      ),
    );

    const versions = outcomes.map((outcome) => outcome.version).sort((a, b) => a - b);
    expect(versions).toEqual(Array.from({ length: 12 }, (_, index) => before + index + 1));
    expect(await version(t.tripId)).toBe(before + 12);
  });

  it("tells listeners the new version after the change is saved", async () => {
    const t = await newTrip();
    const seen: number[] = [];
    const stop = subscribe(t.tripId, (v) => seen.push(v));
    const outcome = await run(t.tripId, t.actor("준호"), {
      type: "item.add",
      items: [{ id: randomUUID(), text: "충전기", date: null, kind: "each" }],
    });
    stop();
    expect(seen).toEqual([outcome.version]);
  });

  it("stores shares that add up to the expense exactly", async () => {
    const t = await newTrip(["준호", "서연"]);
    const expenseId = randomUUID();
    await run(t.tripId, t.actor("준호"), {
      type: "expense.add",
      id: expenseId,
      label: "저녁",
      amount: 10000,
      payerId: t.id("준호"),
      spentOn: "2027-01-03",
      split: { mode: "equal", memberIds: [t.id("민지"), t.id("준호"), t.id("서연")] },
    });

    const shares = await db()
      .select()
      .from(expenseShare)
      .where(eq(expenseShare.expenseId, expenseId));
    expect(shares.map((share) => share.amount).sort()).toEqual([3333, 3333, 3334]);
  });

  it("refuses exact shares that do not add up, and changes nothing", async () => {
    const t = await newTrip();
    const before = await version(t.tripId);
    await expect(
      run(t.tripId, t.actor("민지"), {
        type: "expense.add",
        id: randomUUID(),
        label: "숙소",
        amount: 10000,
        payerId: t.id("민지"),
        spentOn: "2027-01-03",
        split: {
          mode: "exact",
          amounts: [
            { memberId: t.id("민지"), amount: 4000 },
            { memberId: t.id("준호"), amount: 5000 },
          ],
        },
      }),
    ).rejects.toEqual(rejectedWith("split_invalid"));
    expect(await version(t.tripId)).toBe(before);
  });

  it("refuses people from another trip", async () => {
    const t = await newTrip();
    const other = await newTrip();
    await expect(
      run(t.tripId, t.actor("민지"), {
        type: "expense.add",
        id: randomUUID(),
        label: "택시",
        amount: 5000,
        payerId: other.id("준호"),
        spentOn: "2027-01-03",
        split: { mode: "equal", memberIds: [t.id("민지")] },
      }),
    ).rejects.toEqual(rejectedWith("invalid"));
    // A member of one trip cannot act on another, whatever id they send.
    await expect(run(t.tripId, other.actor("준호"), { type: "link.rotate" })).rejects.toEqual(
      rejectedWith("forbidden"),
    );
  });

  it("keeps organiser actions for the organiser", async () => {
    const t = await newTrip(["준호", "서연"]);
    const guest = t.actor("준호");
    for (const command of [
      { type: "trip.delete" },
      { type: "link.rotate" },
      { type: "trip.update", details: { name: "내 여행", startDate: null, endDate: null } },
      { type: "member.remove", memberId: t.id("서연") },
      { type: "member.rename", memberId: t.id("서연"), nickname: "다른이름" },
    ] satisfies Command[]) {
      await expect(run(t.tripId, guest, command)).rejects.toEqual(rejectedWith("forbidden"));
    }
    await expect(
      run(t.tripId, t.actor("민지"), { type: "member.remove", memberId: t.id("민지") }),
    ).rejects.toEqual(rejectedWith("forbidden"));
  });

  it("lets only the receiver confirm a payment", async () => {
    const t = await newTrip(["준호", "서연"]);
    const paymentId = randomUUID();
    const record: Command = {
      type: "payment.record",
      id: paymentId,
      fromId: t.id("준호"),
      toId: t.id("서연"),
      amount: 7000,
    };
    await run(t.tripId, t.actor("준호"), record);
    const confirm: Command = { type: "payment.confirm", paymentId };

    await expect(run(t.tripId, t.actor("준호"), confirm)).rejects.toEqual(
      rejectedWith("forbidden"),
    );
    await run(t.tripId, t.actor("서연"), confirm);
    const [row] = await db().select().from(payment).where(eq(payment.id, paymentId));
    expect(row!.status).toBe("confirmed");
  });

  it("does not let the organiser vouch for their own transfer", async () => {
    const t = await newTrip();
    const record = (fromId: string, toId: string) =>
      run(t.tripId, t.actor("민지"), {
        type: "payment.record",
        id: randomUUID(),
        fromId,
        toId,
        amount: 1000,
      });
    await record(t.id("민지"), t.id("준호"));
    await record(t.id("준호"), t.id("민지"));
    const rows = await db().select().from(payment).where(eq(payment.tripId, t.tripId));
    expect(rows.map((row) => [row.fromId === t.id("민지"), row.status])).toEqual([
      [true, "sent"],
      [false, "confirmed"],
    ]);
  });

  it("stops a removed member at once and frees what they held", async () => {
    const t = await newTrip();
    const itemId = randomUUID();
    await run(t.tripId, t.actor("준호"), {
      type: "item.add",
      items: [{ id: itemId, text: "여권", date: null, kind: "each" }],
    });
    await run(t.tripId, t.actor("준호"), { type: "item.check", itemId, checked: true });

    await run(t.tripId, t.actor("민지"), { type: "member.remove", memberId: t.id("준호") });

    await expect(
      run(t.tripId, t.actor("준호"), { type: "item.check", itemId, checked: false }),
    ).rejects.toEqual(rejectedWith("forbidden"));
    expect(await db().select().from(itemCheck).where(eq(itemCheck.itemId, itemId))).toEqual([]);
    // The nickname is free again for someone new.
    await expect(joinTrip(t.shareToken, "준호", null)).resolves.toMatchObject({
      tripId: t.tripId,
    });
  });

  it("deletes a trip with everything in it", async () => {
    const t = await newTrip();
    const outcome = await run(t.tripId, t.actor("민지"), { type: "trip.delete" });
    expect(outcome.deleted).toBe(true);
    expect(await db().select().from(member).where(eq(member.tripId, t.tripId))).toEqual([]);
    await expect(run(t.tripId, t.actor("민지"), { type: "link.rotate" })).rejects.toEqual(
      rejectedWith("not_found"),
    );
  });
});

describe("plans", () => {
  const fields = { date: "2027-01-03", time: "14:30", title: "렌터카", place: null, note: null };

  it("adds, edits and deletes a plan, within the trip only", async () => {
    const t = await newTrip(["준호", "서연"]);
    const other = await newTrip();
    const planId = randomUUID();
    await run(t.tripId, t.actor("준호"), { type: "plan.add", id: planId, ...fields });
    await run(t.tripId, t.actor("서연"), {
      type: "plan.update",
      planId,
      ...fields,
      place: "제주공항",
    });

    const snapshot = await loadSnapshot(t.tripId, { ...t.actor("서연"), hasAccount: false });
    expect(snapshot!.plans).toEqual([
      { id: planId, ...fields, place: "제주공항", createdBy: t.id("준호") },
    ]);

    const remove: Command = { type: "plan.delete", planId };
    await expect(run(other.tripId, other.actor("민지"), remove)).rejects.toEqual(
      rejectedWith("not_found"),
    );
    await expect(run(t.tripId, t.actor("서연"), remove)).rejects.toEqual(rejectedWith("forbidden"));
    await run(t.tripId, t.actor("준호"), remove);
  });
});

describe("leaving", () => {
  it("lets a member leave, and says so in the feed", async () => {
    const t = await newTrip();
    await run(t.tripId, t.actor("준호"), { type: "member.remove", memberId: t.id("준호") });
    const feed = await db().select().from(activity).where(eq(activity.tripId, t.tripId));
    expect(feed.at(-1)).toMatchObject({ type: "member.leave", subject: "준호" });
  });

  it("deletes an account with its trips, and leaves other people's trips intact", async () => {
    const mine = await newTrip();
    const theirs = await newTrip([]);
    const [row] = await db()
      .select()
      .from(member)
      .where(eq(member.id, mine.id("민지")));
    const userId = row!.userId!;
    await joinTrip(theirs.shareToken, "손님", { id: userId, name: "민지", email: "x@example.com" });

    await deleteAccount(userId);

    expect(await db().select().from(user).where(eq(user.id, userId))).toEqual([]);
    expect(await db().select().from(trip).where(eq(trip.id, mine.tripId))).toEqual([]);
    const left = await db().select().from(member).where(eq(member.tripId, theirs.tripId));
    const guest = left.find((m) => m.nickname === "손님")!;
    expect(guest).toMatchObject({ userId: null });
    expect(guest.removedAt).not.toBeNull();
  });
});

describe("cleaning up", () => {
  it("forgets expired links and very old command ids, and keeps the rest", async () => {
    const t = await newTrip();
    const live = await createRecoveryToken(t.id("준호"));
    const [expired] = await db()
      .insert(recovery)
      .values({ tokenHash: randomUUID(), memberId: t.id("준호"), expiresAt: new Date(0) })
      .returning();
    const [old, recent] = await db()
      .insert(appliedCommand)
      .values([
        { id: randomUUID(), tripId: t.tripId, at: new Date(0) },
        { id: randomUUID(), tripId: t.tripId },
      ])
      .returning();

    await cleanUp();

    const links = await db()
      .select()
      .from(recovery)
      .where(eq(recovery.memberId, t.id("준호")));
    expect(links.map((link) => link.tokenHash)).not.toContain(expired!.tokenHash);
    expect(await redeemRecovery(live)).not.toBeNull();
    const ids = (
      await db().select().from(appliedCommand).where(eq(appliedCommand.tripId, t.tripId))
    ).map((entry) => entry.id);
    expect(ids).toContain(recent!.id);
    expect(ids).not.toContain(old!.id);
  });
});

describe("reading a request body", () => {
  const post = (body: string) => new Request("http://localhost", { method: "POST", body });
  it("reads JSON, and gives up on bad or oversized input", async () => {
    expect(await readJson(post('{"a":1}'))).toEqual({ a: 1 });
    expect(await readJson(post("{nope"))).toBeNull();
    expect(await readJson(post(JSON.stringify("x".repeat(100))), 50)).toBeNull();
  });
});

describe("joining", () => {
  it("treats nicknames that differ only by case as the same", async () => {
    const t = await newTrip(["Sam"]);
    await expect(joinTrip(t.shareToken, "sam", null)).rejects.toEqual(
      rejectedWith("nickname_taken"),
    );
  });

  it("stops working with the old link once it is replaced", async () => {
    const t = await newTrip();
    await run(t.tripId, t.actor("민지"), { type: "link.rotate" });
    await expect(joinTrip(t.shareToken, "서연", null)).rejects.toEqual(rejectedWith("not_found"));
  });

  it("accepts a recovery link once, even when two devices race", async () => {
    const t = await newTrip();
    const token = await createRecoveryToken(t.id("준호"));
    const results = await Promise.all([redeemRecovery(token), redeemRecovery(token)]);
    expect(results.filter((result) => result !== null)).toHaveLength(1);
    expect(await redeemRecovery(token)).toBeNull();
  });
});
