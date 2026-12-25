import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";

import { db } from "./db/client";
import * as schema from "./db/schema";
import { env } from "./env";

function create() {
  const { APP_URL, BETTER_AUTH_SECRET, SIGNUP, CLIENT_IP_HEADER, RATE_LIMIT } = env();
  return betterAuth({
    baseURL: APP_URL,
    secret: BETTER_AUTH_SECRET,
    database: drizzleAdapter(db(), { provider: "pg", schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      disableSignUp: SIGNUP === "closed",
      // Whoever knew the old password is signed out everywhere.
      revokeSessionsOnPasswordReset: true,
    },
    // Trips are planned over months; a weekly sign-out would interrupt that.
    session: { expiresIn: 60 * 60 * 24 * 90 },
    rateLimit: { enabled: RATE_LIMIT === "on" },
    advanced: { ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] } },
    telemetry: { enabled: false },
    // Must stay last: it copies Set-Cookie headers onto server action responses.
    plugins: [nextCookies()],
  });
}

type Auth = ReturnType<typeof create>;
const store = globalThis as { listifyAuth?: Auth };

export function auth(): Auth {
  return (store.listifyAuth ??= create());
}

export type SessionUser = { id: string; name: string; email: string };

export async function currentUser(): Promise<SessionUser | null> {
  const session = await auth().api.getSession({ headers: await headers() });
  return session
    ? { id: session.user.id, name: session.user.name, email: session.user.email }
    : null;
}
