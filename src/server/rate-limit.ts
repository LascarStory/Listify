import "server-only";

import { env } from "./env";

type Window = { startedAt: number; count: number };

const store = globalThis as { listifyRateWindows?: Map<string, Window> };
const windows = (store.listifyRateWindows ??= new Map());

const MINUTE = 60_000;

export const RATE_LIMITS = {
  command: { max: 240, windowMs: MINUTE },
  auth: { max: 10, windowMs: MINUTE },
  /** Per account, whatever address the attempts come from. */
  password: { max: 20, windowMs: 15 * MINUTE },
  createTrip: { max: 30, windowMs: 60 * MINUTE },
  // A whole group often joins at once from the same Wi-Fi.
  join: { max: 60, windowMs: MINUTE },
  recover: { max: 10, windowMs: MINUTE },
  draft: { max: 10, windowMs: 60 * MINUTE },
  eventStream: { max: 60, windowMs: MINUTE },
} as const;

/**
 * Fixed-window limit kept in memory. Returns false once `key` has used up its
 * allowance. Counts reset on restart, which is acceptable for one small server.
 */
export function allow(
  kind: keyof typeof RATE_LIMITS,
  key: string,
  now: number = Date.now(),
): boolean {
  if (env().RATE_LIMIT === "off") return true;
  const { max, windowMs } = RATE_LIMITS[kind];
  const id = `${kind}:${key}`;
  const current = windows.get(id);

  if (!current || now - current.startedAt >= windowMs) {
    if (windows.size > 50_000) sweep(now);
    windows.set(id, { startedAt: now, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= max;
}

function sweep(now: number) {
  const longest = Math.max(...Object.values(RATE_LIMITS).map((limit) => limit.windowMs));
  for (const [id, window] of windows) {
    if (now - window.startedAt >= longest) windows.delete(id);
  }
}
