import "server-only";

import { createHash, randomBytes } from "node:crypto";

/** A URL-safe random token with 192 bits of entropy. */
export function newToken(): string {
  return randomBytes(24).toString("base64url");
}

/**
 * Tokens are random and long, so a plain SHA-256 is enough to store them:
 * there is nothing for a slow password hash to protect against.
 */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
