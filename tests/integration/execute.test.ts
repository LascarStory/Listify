import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import type { Actor } from "@/domain/permissions";
import { db } from "@/server/db/client";
import { activity, expenseShare, itemCheck, member, payment, trip, user } from "@/server/db/schema";
import { execute, Rejected } from "@/server/execute";
import { subscribe } from "@/server/pubsub";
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
