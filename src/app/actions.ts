"use server";

import { APIError } from "better-auth/api";
import type { Route } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { isLocale, LOCALE_COOKIE } from "@/i18n/locales";
import { rememberDevice, resolveActor } from "@/server/actor";
import { auth, currentUser } from "@/server/auth";
import { env } from "@/server/env";
import { deleteAccount } from "@/server/account";
import { Rejected } from "@/server/execute";
import { allow } from "@/server/rate-limit";
import { createRecoveryToken, createTrip, joinTrip, redeemRecovery } from "@/server/trips";
import { currencySchema, nicknameSchema, tripDetailsSchema } from "@/trip/commands";

/**
 * `error` is a key under the form's `errors` messages, or null. React empties a
 * form after its action ran, so `values` hands back what was typed. Passwords
 * are never sent back.
 */
export type FormState<E extends string = string> = {
  error: E | null;
  values?: Record<string, string>;
  done?: boolean;
};

const typed = (form: FormData, ...names: string[]) =>
  Object.fromEntries(names.map((name) => [name, String(form.get(name) ?? "")]));

const MIN_PASSWORD = 10;

type AuthError =
  | "invalid"
  | "wrongPassword"
  | "linkExpired"
  | "credentials"
  | "exists"
  | "passwordShort"
  | "closed"
  | "rateLimited"
  | "unknown";

/** Only trip and invite pages are worth returning to; anything else could be a trick link. */
const RETURN_PATH = /^\/[jt]\/[\w-]+$/;
function returnPath(form: FormData): Route {
  const next = String(form.get("next") ?? "");
  return (RETURN_PATH.test(next) ? next : "/") as Route;
}

const AUTH_ERRORS: Record<string, AuthError> = {
  INVALID_EMAIL: "invalid",
  INVALID_PASSWORD: "wrongPassword",
  INVALID_TOKEN: "linkExpired",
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
  const values = typed(form, "name", "email");
  if (!allow("auth", await clientKey())) return { error: "rateLimited", values };
  const input = registration.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "invalid", values };
  if (input.data.password.length < MIN_PASSWORD) return { error: "passwordShort", values };

  try {
    await auth().api.signUpEmail({ body: input.data, headers: await headers() });
  } catch (error) {
    return { ...authError(error), values };
  }
  redirect(returnPath(form));
}

export async function signInAction(
  _previous: FormState<AuthError>,
  form: FormData,
): Promise<FormState<AuthError>> {
  const values = typed(form, "email");
  if (!allow("auth", await clientKey())) return { error: "rateLimited", values };
  const input = credentials.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "credentials", values };
  if (!allow("password", input.data.email.toLowerCase())) return { error: "rateLimited", values };

  try {
    await auth().api.signInEmail({ body: input.data, headers: await headers() });
  } catch (error) {
    const failure = authError(error);
    // For whoever runs the server: repeated lines from one address are a guessing attempt.
    // The email is left out so that logs hold no personal data.
    console.warn(`login failed from ${await clientKey()}`);
    return { ...failure, values };
  }
  redirect(returnPath(form));
}

export async function changePasswordAction(
  _previous: FormState<AuthError>,
  form: FormData,
): Promise<FormState<AuthError>> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!allow("password", user.id)) return { error: "rateLimited" };
  const currentPassword = String(form.get("currentPassword") ?? "");
  const newPassword = String(form.get("newPassword") ?? "");
  if (newPassword.length < MIN_PASSWORD) return { error: "passwordShort" };

  try {
    await auth().api.changePassword({
      body: { currentPassword, newPassword, revokeOtherSessions: true },
      headers: await headers(),
    });
  } catch (error) {
    return authError(error);
  }
  // A fresh request, because this one still carries the login that was just replaced.
  redirect("/account?changed=1");
}

/** Sets a new password from a link the operator made (see deploy/reset-password.sh). */
export async function resetPasswordAction(
  token: string,
  _previous: FormState<AuthError>,
  form: FormData,
): Promise<FormState<AuthError>> {
  if (!allow("auth", await clientKey())) return { error: "rateLimited" };
  const newPassword = String(form.get("newPassword") ?? "");
  if (newPassword.length < MIN_PASSWORD) return { error: "passwordShort" };
  try {
    await auth().api.resetPassword({ body: { newPassword, token }, headers: await headers() });
  } catch (error) {
    return authError(error);
  }
  return { error: null, done: true };
}

export async function deleteAccountAction(
  _previous: FormState<AuthError>,
  form: FormData,
): Promise<FormState<AuthError>> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!allow("password", user.id)) return { error: "rateLimited" };
  try {
    await auth().api.verifyPassword({
      body: { password: String(form.get("password") ?? "") },
      headers: await headers(),
    });
    await auth().api.signOut({ headers: await headers() });
  } catch (error) {
    return authError(error);
  }
  await deleteAccount(user.id);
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
  _previous: FormState<"invalid" | "rateLimited">,
  form: FormData,
): Promise<FormState<"invalid" | "rateLimited">> {
  const user = await currentUser();
  if (!user) redirect("/login");

  const input = newTrip.safeParse(Object.fromEntries(form));
  const details = input.success ? tripDetailsSchema.safeParse(input.data) : null;
  const values = typed(form, "name", "startDate", "endDate", "currency");
  if (!input.success || !details?.success) return { error: "invalid", values };
  if (!allow("createTrip", user.id)) return { error: "rateLimited", values };

  const tripId = await createTrip(user, details.data, input.data.currency);
  redirect(`/t/${tripId}`);
}

type JoinError = "invalid" | "nickname_taken" | "limit_reached" | "not_found" | "rate_limited";

export async function joinTripAction(
  shareToken: string,
  _previous: FormState<JoinError>,
  form: FormData,
): Promise<FormState<JoinError>> {
  const values = typed(form, "nickname");
  if (!allow("join", await clientKey())) return { error: "rate_limited", values };
  const nickname = nicknameSchema.safeParse(form.get("nickname"));
  if (!nickname.success) return { error: "invalid", values };

  let joined;
  try {
    joined = await joinTrip(shareToken, nickname.data, await currentUser());
  } catch (error) {
    if (!(error instanceof Rejected)) throw error;
    return { error: error.reason as JoinError, values };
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
