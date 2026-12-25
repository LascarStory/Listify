import "server-only";

import { sql } from "drizzle-orm";

import { member, trip } from "./db/schema";

/** How many people are in a trip now, as a column for queries that select from `trip`. */
export const activeMembers = sql<number>`(
  select count(*)::int from ${member} as m
  where m.trip_id = ${trip.id} and m.removed_at is null
)`;
