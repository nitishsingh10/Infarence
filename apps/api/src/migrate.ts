import { readFile } from "node:fs/promises";
import pg from "pg";

// Apply the idempotent migration explicitly. Starting the API never alters a database.
if (!process.env.DATABASE_URL)
  throw new Error("Set DATABASE_URL before running the intake migration.");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
try {
  await client.connect();
  await client.query(
    await readFile(new URL("../migrations/0001_intake.sql", import.meta.url), "utf8"),
  );
  console.log("Intake tables ready.");
} finally {
  await client.end();
}
