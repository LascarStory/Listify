import "server-only";

import { lt } from "drizzle-orm";

import { db } from "./db/client";
import { appliedCommand, recovery, session, verification } from "./db/schema";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Longer than a phone would plausibly stay offline with unsent changes. */
const COMMAND_MEMORY_DAYS = 90;

/** Removes rows that no longer mean anything, so the database does not grow forever. */
export async function cleanUp(now = new Date()) {
  await db().delete(recovery).where(lt(recovery.expiresAt, now));
  await db().delete(session).where(lt(session.expiresAt, now));
  await db().delete(verification).where(lt(verification.expiresAt, now));
  await db()
    .delete(appliedCommand)
    .where(lt(appliedCommand.at, new Date(now.getTime() - COMMAND_MEMORY_DAYS * DAY_MS)));
}

/** Cleans up now and once a day. A failure is logged and tried again the next day. */
export function scheduleCleanUp() {
  const run = () => cleanUp().catch((error: unknown) => console.error("Clean-up failed", error));
  void run();
  setInterval(run, DAY_MS).unref();
}
