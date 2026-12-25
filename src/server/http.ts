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
  rate_limited: 429,
};

/** The session ended or the cookie is gone. Unsent changes are worth keeping. */
export function signedOut(): Response {
  return Response.json({ error: "signed_out" }, { status: 401 });
}

/** Reads a JSON body, giving up (null) once it is larger than any honest request. */
export async function readJson(request: Request, maxBytes = 256 * 1024): Promise<unknown> {
  if (!request.body) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > maxBytes) return null;
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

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
