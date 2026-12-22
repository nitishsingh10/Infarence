// Run Playwright against the compiled Express service and a disposable PostgreSQL schema.

import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import pg from "pg";

// The test database must be local. Never use the developer's DATABASE_URL or .env file.
const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString || !["localhost", "127.0.0.1"].includes(new URL(connectionString).hostname)) {
  throw new Error("An isolated local PostgreSQL instance is required.");
}
const schema = "browser_" + crypto.randomUUID().replaceAll("-", "");
const isolated = new URL(connectionString);
isolated.searchParams.set("options", "-c search_path=" + schema);
const apiRoot = new URL("../../", import.meta.url);

// Exercise the same migration entry point as a release, including a safe second run.
// Pass only the temporary URL so neither process can inherit paid service credentials.
function migrate() {
  execFileSync(process.execPath, ["src/migrate.ts"], {
    cwd: apiRoot,
    env: { DATABASE_URL: isolated.href },
    timeout: 15000,
  });
}

// Use the entire production router, configuration and database pools, bound to loopback only.
async function serve() {
  const server = spawn(process.execPath, ["dist/server.js"], {
    cwd: apiRoot,
    stdio: "inherit",
    env: {
      NODE_ENV: "production",
      API_HOST: "127.0.0.1",
      PORT: "4197",
      WEB_ORIGIN: "http://127.0.0.1:3197",
      DATABASE_URL: isolated.href,
      INTAKE_IP_SECRET: crypto.randomUUID(),
    },
  });

  // Playwright stops the fixture after both browser profiles finish. Wait for connections
  // to close before dropping tables, even when a browser assertion failed.
  process.once("SIGTERM", () => server.kill());
  process.once("SIGINT", () => server.kill());
  const [code] = await once(server, "exit");
  if (code) {
    throw new Error("The built API failed to start. Run npm run build before browser tests.");
  }
}

const client = new pg.Client({ connectionString });
await client.connect();
try {
  await client.query("CREATE SCHEMA " + schema);
  migrate();
  migrate();

  // Verify both migrations landed in the isolated schema before accepting test requests.
  await client.query(`SELECT 1 FROM ${schema}.intake_daily, ${schema}.intake_limits LIMIT 0`);
  await client.query(`
    SELECT 1
    FROM ${schema}.public_reports, ${schema}.report_leads, ${schema}.report_limits
    LIMIT 0
  `);
  await serve();
} finally {
  // Drop only this run's randomly named schema, including after a failed migration.
  await client.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");
  await client.end();
}
