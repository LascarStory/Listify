"use server";

import { APIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { isLocale, LOCALE_COOKIE } from "@/i18n/locales";
import { rememberDevice, resolveActor } from "@/server/actor";
import { auth, currentUser } from "@/server/auth";
import { env } from "@/server/env";
import { Rejected } from "@/server/execute";
import { allow } from "@/server/rate-limit";
import { createRecoveryToken, createTrip, joinTrip, redeemRecovery } from "@/server/trips";
import { currencySchema, nicknameSchema, tripDetailsSchema } from "@/trip/commands";

/** `error` is a key under the form's `errors` messages, or null. */
export type FormState<E extends string = string> = { error: E | null };

type AuthError =
  "invalid" | "credentials" | "exists" | "passwordShort" | "closed" | "rateLimited" | "unknown";

const AUTH_ERRORS: Record<string, AuthError> = {
  INVALID_EMAIL: "invalid",
  INVALID_EMAIL_OR_PASSWORD: "credentials",
  USER_ALREADY_EXISTS: "exists",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "exists",
  PASSWORD_TOO_SHORT: "passwordShort",
  PASSWORD_TOO_LONG: "invalid",
  EMAIL_PASSWORD_SIGN_UP_DISABLED: "closed",
};

const credentials = z.object({ email: z.email().max(254), password: z.string().min(1).max(128) });
const registration = credentials.extend({ name: nicknameSchema });

async function clientKey(): Promise<string> {
  const value = (await headers()).get(env().CLIENT_IP_HEADER);
  return value?.split(",")[0]?.trim() || "unknown";
}

function authError(error: unknown): FormState<AuthError> {
  if (!(error instanceof APIError)) throw error;
  const code = (error.body as { code?: string } | undefined)?.code ?? "";
  return { error: AUTH_ERRORS[code] ?? "unknown" };
}

export async function signUpAction(
  _previous: FormState<AuthError>,
  form: FormData,
): Promise<FormState<AuthError>> {
  if (!allow("auth", await clientKey())) return { error: "rateLimited" };
  const input = registration.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "invalid" };
  if (input.data.password.length < 10) return { error: "passwordShort" };

  try {
    await auth().api.signUpEmail({ body: input.data, headers: await headers() });
  } catch (error) {
    return authError(error);
  }
  redirect("/");
}

export async function signInAction(
  _previous: FormState<AuthError>,
  form: FormData,
): Promise<FormState<AuthError>> {
  if (!allow("auth", await clientKey())) return { error: "rateLimited" };
  const input = credentials.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "credentials" };

  try {
    await auth().api.signInEmail({ body: input.data, headers: await headers() });
  } catch (error) {
    return authError(error);
  }
  redirect("/");
}

export async function signOutAction() {
  await auth().api.signOut({ headers: await headers() });
  redirect("/");
}

const newTrip = z.object({
  name: z.string(),
  startDate: z.string().transform((value) => value || null),
  endDate: z.string().transform((value) => value || null),
  currency: currencySchema,
});

export async function createTripAction(
  _previous: FormState<"invalid">,
  form: FormData,
): Promise<FormState<"invalid">> {
  const user = await currentUser();
  if (!user) redirect("/login");

  const input = newTrip.safeParse(Object.fromEntries(form));
  const details = input.success ? tripDetailsSchema.safeParse(input.data) : null;
  if (!input.success || !details?.success) return { error: "invalid" };

  const tripId = await createTrip(user, details.data, input.data.currency);
  redirect(`/t/${tripId}`);
}

type JoinError = "invalid" | "nickname_taken" | "limit_reached" | "not_found" | "rate_limited";

export async function joinTripAction(
  shareToken: string,
  _previous: FormState<JoinError>,
  form: FormData,
): Promise<FormState<JoinError>> {
  if (!allow("join", await clientKey())) return { error: "rate_limited" };
  const nickname = nicknameSchema.safeParse(form.get("nickname"));
  if (!nickname.success) return { error: "invalid" };

  let joined;
  try {
    joined = await joinTrip(shareToken, nickname.data, await currentUser());
  } catch (error) {
    if (!(error instanceof Rejected)) throw error;
    return { error: error.reason as JoinError };
  }
  if (joined.secret) await rememberDevice(joined.tripId, joined.secret);
  redirect(`/t/${joined.tripId}`);
}

/** Makes a one-time link for the current guest to open on another device. */
export async function createRecoveryLinkAction(tripId: string): Promise<{ url: string } | null> {
  const actor = await resolveActor(tripId);
  if (!actor || !allow("recover", actor.memberId)) return null;
  const token = await createRecoveryToken(actor.memberId);
  return { url: new URL(`/r/${token}`, env().APP_URL).href };
}

export async function redeemRecoveryAction(token: string) {
  if (!allow("recover", await clientKey())) redirect(`/r/${token}`);
  const redeemed = await redeemRecovery(token);
  if (!redeemed) redirect(`/r/${token}`);
  await rememberDevice(redeemed.tripId, redeemed.secret);
  redirect(`/t/${redeemed.tripId}`);
}

export async function setLocaleAction(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}
