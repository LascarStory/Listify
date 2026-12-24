import "server-only";

import type { Rejection } from "@/trip/commands";

import { env } from "./env";

const STATUS: Record<Rejection, number> = {
  invalid: 400,
  split_invalid: 400,
  forbidden: 403,
  not_found: 404,
  nickname_taken: 409,
  limit_reached: 409,
  member_has_history: 409,
  rate_limited: 429,
};

export function rejection(reason: Rejection): Response {
  return Response.json({ error: reason }, { status: STATUS[reason] });
}

/**
 * Blocks cross-site requests that would ride on a member's cookies. Browsers
 * state where a request comes from; a client that sends neither header is not
 * a browser and carries no ambient cookies worth protecting.
 */
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(env().APP_URL).origin;
}

export function clientIp(request: Request): string {
  const value = request.headers.get(env().CLIENT_IP_HEADER);
  return value?.split(",")[0]?.trim() || "unknown";
}
