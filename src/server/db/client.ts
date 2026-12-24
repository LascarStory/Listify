import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { env } from "../env";
import * as schema from "./schema";

function connect() {
  const pool = new Pool({ connectionString: env().DATABASE_URL, max: 10 });
  return drizzle({ client: pool, schema });
}

export type Database = ReturnType<typeof connect>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

// One pool per process, kept across hot reloads in development.
const store = globalThis as { listifyDb?: Database };

export function db(): Database {
  return (store.listifyDb ??= connect());
}
