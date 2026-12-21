import { readFile } from "node:fs/promises";
import pg from "pg";

// Apply both additive migrations atomically. Starting the API never alters a database.
if (!process.env.DATABASE_URL) {
  throw new Error("Set DATABASE_URL before running migrations.");
}
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await client.query("BEGIN");
  for (const file of ["0001_intake.sql", "0002_reports.sql"]) {
    await client.query(await readFile(new URL("../migrations/" + file, import.meta.url), "utf8"));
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
