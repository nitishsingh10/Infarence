// Runs the isolated Express backend for Playwright and removes its temporary schema on exit.

import express from "express";
import pg from "pg";
import { readFile } from "node:fs/promises";
import { reportStore } from "../../src/reports/store.ts";
import { reportRouter } from "../../src/reports/router.ts";

// Playwright only. Never import production configuration, contact Resend or use DATABASE_URL.
const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString || !["localhost", "127.0.0.1"].includes(new URL(connectionString).hostname)) {
  throw new Error("An isolated local PostgreSQL instance is required.");
}
const schema = "browser_" + crypto.randomUUID().replaceAll("-", "");
const client = new pg.Client({ connectionString });
await client.connect();
await client.query("CREATE SCHEMA " + schema);
const pool = new pg.Pool({ connectionString, options: "-c search_path=" + schema });
await pool.query(
  await readFile(new URL("../../migrations/0002_reports.sql", import.meta.url), "utf8"),
);

// Requests exercise the real Express routes and persistence. Email is intentionally unavailable.
const app = express();
app.get("/health", (_req, res) => res.sendStatus(200));
app.use(
  "/reports",
  reportRouter({ origin: "http://127.0.0.1:3197", store: reportStore(pool, crypto.randomUUID()) }),
);
const server = app.listen(4197, "127.0.0.1");

// Remove just this run's random schema when Playwright shuts down its test servers.
async function cleanup() {
  server.close();
  await pool.end();
  await client.query("DROP SCHEMA " + schema + " CASCADE");
  await client.end();
}

process.once("SIGTERM", cleanup);
process.once("SIGINT", cleanup);
