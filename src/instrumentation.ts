/** Runs once when the server starts, before it accepts requests. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("./server/env");
  const { runMigrations } = await import("./server/db/migrate");
  const { scheduleCleanUp } = await import("./server/maintenance");
  await runMigrations(env().DATABASE_URL);
  scheduleCleanUp();
}
