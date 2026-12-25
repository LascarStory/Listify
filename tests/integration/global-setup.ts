import { runMigrations } from "../../src/server/db/migrate";

export default async function setup() {
  await runMigrations(
    process.env.TEST_DATABASE_URL ?? "postgres://listify:listify@localhost:5432/listify_test",
  );
}
