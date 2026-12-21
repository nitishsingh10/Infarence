// Explicit npm run migrate entry point. API startup never applies schema changes.

import { readFile } from "node:fs/promises";
import pg from "pg";

// Apply additive changes in dependency order. CREATE TABLE IF NOT EXISTS makes reruns safe.
const migrations = ["0001_intake.sql", "0002_reports.sql"];

if (!process.env.DATABASE_URL) {
  throw new Error("Set DATABASE_URL before running migrations.");
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

try {
  await client.connect();

  // One connection owns the transaction. A failure in the second migration must
  // also undo any tables created by the first one during this run.
  await client.query("BEGIN");
  for (const file of migrations) {
    const path = new URL("../migrations/" + file, import.meta.url);
    const sql = await readFile(path, "utf8");
    await client.query(sql);
  }
  await client.query("COMMIT");
  console.log("Intake and report tables ready.");
} catch {
  // Closing the connection rolls back an uncommitted transaction without printing credentials.
  console.error("Migration failed. Check the database connection and schema permissions.");
  process.exitCode = 1;
} finally {
  await client.end();
}
