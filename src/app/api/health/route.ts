import { sql } from "drizzle-orm";

import { db } from "@/server/db/client";

export const dynamic = "force-dynamic";

/** Used by the container health check: healthy only while the database answers. */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await db().execute(sql`select 1`);
    return Response.json({ status: "ok" }, { headers });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
