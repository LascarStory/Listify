import "server-only";

import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { z } from "zod";

import type { Currency } from "@/domain/money";
import { LIMITS, type tripDetailsSchema } from "@/trip/commands";

import type { SessionUser } from "./auth";
import { db } from "./db/client";
import { activity, device, member, recovery, trip } from "./db/schema";
import { activeMemberCount, bumpVersion, Rejected } from "./execute";
import { publish } from "./pubsub";
import { hashToken, newToken } from "./secrets";

type TripDetails = z.infer<typeof tripDetailsSchema>;

const RECOVERY_LIFETIME_MS = 24 * 60 * 60 * 1000;

export async function createTrip(
  user: SessionUser,
  details: TripDetails,
  currency: Currency,
): Promise<string> {
  return db().transaction(async (tx) => {
    const [created] = await tx
      .insert(trip)
      .values({ ...details, currency, shareToken: newToken() })
      .returning({ id: trip.id });
    await tx.insert(member).values({
      tripId: created!.id,
      nickname: user.name.slice(0, LIMITS.nickname),
      role: "owner",
      userId: user.id,
    });
    return created!.id;
  });
}

export async function listTrips(userId: string) {
  return db()
    .select({
      id: trip.id,
      name: trip.name,
      startDate: trip.startDate,
      endDate: trip.endDate,
      role: member.role,
      members: sql<number>`(
        select count(*)::int from ${member} as m
        where m.trip_id = ${trip.id} and m.removed_at is null
      )`,
    })
    .from(member)
    .innerJoin(trip, eq(trip.id, member.tripId))
    .where(and(eq(member.userId, userId), isNull(member.removedAt)))
    .orderBy(desc(trip.createdAt));
}

/** What a visitor with the share link may see before joining. */
export async function findInvitation(shareToken: string) {
  const [row] = await db()
    .select({ id: trip.id, name: trip.name })
    .from(trip)
    .where(eq(trip.shareToken, shareToken));
  return row ?? null;
}

export type Joined = { tripId: string; secret: string | null };

/**
 * Adds a member through the share link. A signed-in visitor is tied to their
 * account; anyone else gets a secret for their browser to keep.
 */
export async function joinTrip(
  shareToken: string,
  nickname: string,
  user: SessionUser | null,
): Promise<Joined> {
  const joined = await db().transaction(async (tx) => {
    const [found] = await tx
      .select({ id: trip.id })
      .from(trip)
      .where(eq(trip.shareToken, shareToken))
      .for("update");
    if (!found) throw new Rejected("not_found");
    const tripId = found.id;

    if ((await activeMemberCount(tx, tripId)) >= LIMITS.members)
      throw new Rejected("limit_reached");
    const [taken] = await tx
      .select({ id: member.id })
      .from(member)
      .where(
        and(
          eq(member.tripId, tripId),
          isNull(member.removedAt),
          sql`lower(${member.nickname}) = lower(${nickname})`,
        ),
      );
    if (taken) throw new Rejected("nickname_taken");

    const [created] = await tx
      .insert(member)
      .values({ tripId, nickname, role: "member", userId: user?.id ?? null })
      .returning({ id: member.id });
    const memberId = created!.id;

    const secret = user ? null : newToken();
    if (secret) await tx.insert(device).values({ secretHash: hashToken(secret), memberId });

    await tx.insert(activity).values({ tripId, memberId, type: "member.join", subject: nickname });
    return { tripId, secret, version: await bumpVersion(tx, tripId) };
  });

  publish(joined.tripId, joined.version);
  return { tripId: joined.tripId, secret: joined.secret };
}

/** Makes a link a guest can open on another device to keep their identity. */
export async function createRecoveryToken(memberId: string): Promise<string> {
  const token = newToken();
  await db()
    .insert(recovery)
    .values({
      tokenHash: hashToken(token),
      memberId,
      expiresAt: new Date(Date.now() + RECOVERY_LIFETIME_MS),
    });
  return token;
}

/** Who a recovery link is for, without using it up. */
export async function findRecovery(token: string) {
  const [row] = await db()
    .select({ tripId: trip.id, tripName: trip.name, nickname: member.nickname })
    .from(recovery)
    .innerJoin(member, eq(member.id, recovery.memberId))
    .innerJoin(trip, eq(trip.id, member.tripId))
    .where(
      and(
        eq(recovery.tokenHash, hashToken(token)),
        gt(recovery.expiresAt, new Date()),
        isNull(member.removedAt),
      ),
    );
  return row ?? null;
}

/** Uses a recovery link once and registers this browser as the member's device. */
export async function redeemRecovery(
  token: string,
): Promise<{ tripId: string; secret: string } | null> {
  return db().transaction(async (tx) => {
    const [used] = await tx
      .delete(recovery)
      .where(and(eq(recovery.tokenHash, hashToken(token)), gt(recovery.expiresAt, new Date())))
      .returning({ memberId: recovery.memberId });
    if (!used) return null;

    const [owner] = await tx
      .select({ tripId: member.tripId })
      .from(member)
      .where(and(eq(member.id, used.memberId), isNull(member.removedAt)));
    if (!owner) return null;

    const secret = newToken();
    await tx.insert(device).values({ secretHash: hashToken(secret), memberId: used.memberId });
    return { tripId: owner.tripId, secret };
  });
}
