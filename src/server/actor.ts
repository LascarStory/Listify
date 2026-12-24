import "server-only";

import { and, eq, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";

import type { Actor } from "@/domain/permissions";

import { currentUser } from "./auth";
import { db } from "./db/client";
import { device, member } from "./db/schema";
import { env } from "./env";
import { hashToken } from "./secrets";

export type TripActor = Actor & { hasAccount: boolean };

const uuid = z.uuid();
export const isUuid = (value: string) => uuid.safeParse(value).success;

const cookieName = (tripId: string) => `listify_member_${tripId}`;

/** Remembers a guest on this browser. Only server actions and route handlers may call it. */
export async function rememberDevice(tripId: string, secret: string) {
  (await cookies()).set(cookieName(tripId), secret, {
    httpOnly: true,
    sameSite: "lax",
    secure: env().APP_URL.startsWith("https://"),
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

/**
 * Who is making this request, as a member of the trip. An account that
 * belongs to the trip wins over a guest cookie. Null means "not a member".
 */
export async function resolveActor(tripId: string): Promise<TripActor | null> {
  if (!isUuid(tripId)) return null;
  const active = and(eq(member.tripId, tripId), isNull(member.removedAt));

  const user = await currentUser();
  if (user) {
    const [row] = await db()
      .select({ id: member.id, role: member.role })
      .from(member)
      .where(and(active, eq(member.userId, user.id)));
    if (row) return { memberId: row.id, role: row.role, hasAccount: true };
  }

  const secret = (await cookies()).get(cookieName(tripId))?.value;
  if (!secret) return null;
  const [row] = await db()
    .select({ id: member.id, role: member.role })
    .from(device)
    .innerJoin(member, eq(member.id, device.memberId))
    .where(and(active, eq(device.secretHash, hashToken(secret))));
  return row ? { memberId: row.id, role: row.role, hasAccount: false } : null;
}
