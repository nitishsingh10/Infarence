import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { dailyLimitNanoUsd, intakeRate, reservationNanoUsd } from "./rates.ts";

export type Decision = "reserved" | "rate" | "budget" | "rollover" | "unverified";
export type Reserve = (ip: string) => Promise<Decision>;

// Only the integration tests override database time. No client controls dates or prices.
export function makeReserve(pool: pg.Pool, secret: string, clock?: Date): Reserve {
  const db = drizzle(pool);
  return async (ip) => {
    if (
      !ip ||
      secret.length < 32 ||
      !Number.isSafeInteger(reservationNanoUsd) ||
      reservationNanoUsd <= 0 ||
      reservationNanoUsd > dailyLimitNanoUsd
    ) {
      return "unverified";
    }
    const key = createHmac("sha256", secret).update(ip).digest("hex");
    const now = clock ? sql`${clock.toISOString()}::timestamptz` : sql`statement_timestamp()`;
    const started = performance.now();

    // One atomic PostgreSQL statement serializes competing writers on each conflict key.
    // The IP bucket must admit the attempt before the shared daily ledger can be charged.
    const result = await db.execute<{ decision: Decision }>(sql`
      WITH stamp AS (
        SELECT instant, (instant AT TIME ZONE 'UTC')::date AS day,
               date_trunc('minute',instant,'UTC') AS minute
        FROM (SELECT ${now} AS instant) AS source
      ), expired AS (
        DELETE FROM intake_limits WHERE bucket < (SELECT minute FROM stamp) - interval '1 hour'
      ), allowed AS (
        INSERT INTO intake_limits (bucket,client_key,attempts)
        SELECT minute,${key},1 FROM stamp
        ON CONFLICT (bucket,client_key) DO UPDATE
          SET attempts = intake_limits.attempts + 1 WHERE intake_limits.attempts < 5
        RETURNING 1
      ), status AS (
        SELECT day, CASE
          WHEN NOT EXISTS (SELECT FROM allowed) THEN 'rate'
          WHEN day < ${intakeRate.checkedOn}::date OR day >= ${intakeRate.recheckBy}::date THEN 'unverified'
          WHEN (instant AT TIME ZONE 'UTC')::time >= time '23:59:00' THEN 'rollover'
          ELSE 'ready' END AS state FROM stamp
      ), booked AS (
        INSERT INTO intake_daily (billing_day,reserved_nano_usd)
        SELECT day,${reservationNanoUsd} FROM status WHERE state='ready'
        ON CONFLICT (billing_day) DO UPDATE
          SET reserved_nano_usd = intake_daily.reserved_nano_usd + excluded.reserved_nano_usd
          WHERE intake_daily.reserved_nano_usd <= ${dailyLimitNanoUsd} - excluded.reserved_nano_usd
        RETURNING 1
      )
      SELECT CASE WHEN state <> 'ready' THEN state
        WHEN EXISTS (SELECT FROM booked) THEN 'reserved' ELSE 'budget' END AS decision FROM status
    `);

    // Never dispatch on an ambiguous commit or a long queue delay close to midnight.
    // All reservations, even timeouts, remain charged for the entire UTC day.
    if (performance.now() - started > 10000) {
      return "unverified";
    }
    return result.rows[0]?.decision ?? "unverified";
  };
}

// Neon accepts standard PostgreSQL connections. Never fall back to a process-local counter.
export function connectGuard(url: string, secret: string) {
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
    query_timeout: 8000,
  });
  pool.on("error", () => console.error("Intake database connection unavailable."));
  return makeReserve(pool, secret);
}
