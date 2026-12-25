import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "./db/client";
import { activity, member, trip, user } from "./db/schema";
import { bumpVersion, endMembership } from "./execute";
import { publish } from "./pubsub";

/**
 * Erases an account. Trips it owns go with it; in other people's trips it
 * leaves like any member would, so their expenses still add up.
 */
export async function deleteAccount(userId: string) {
  const changed = await db().transaction(async (tx) => {
    const memberships = await tx
      .select({
        id: member.id,
        tripId: member.tripId,
        role: member.role,
        nickname: member.nickname,
      })
      .from(member)
      .where(and(eq(member.userId, userId), isNull(member.removedAt)))
      // Always lock trips in the same order, so two of these cannot block each other.
      .orderBy(member.tripId);

    const versions: { tripId: string; version: number }[] = [];
    for (const { id, tripId, role, nickname } of memberships) {
      const [locked] = await tx
        .select({ version: trip.version })
        .from(trip)
        .where(eq(trip.id, tripId))
        .for("update");
      if (!locked) continue;
      if (role === "owner") {
        await tx.delete(trip).where(eq(trip.id, tripId));
        versions.push({ tripId, version: locked.version + 1 });
      } else {
        await endMembership(tx, id);
        await tx
          .insert(activity)
          .values({ tripId, memberId: id, type: "member.leave", subject: nickname });
        versions.push({ tripId, version: await bumpVersion(tx, tripId) });
      }
    }
    await tx.delete(user).where(eq(user.id, userId));
    return versions;
  });
  for (const { tripId, version } of changed) publish(tripId, version);
}
