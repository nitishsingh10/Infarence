// Reserves the maximum cost of a single AI call against the shared $5 daily budget.

import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type pg from "pg";
import { databasePool } from "../database.ts";
import { dailyLimitNanoUsd, intakeRate, reservationNanoUsd } from "./rates.ts";

export type Decision = "reserved" | "rate" | "budget" | "rollover" | "unverified";
export type Reserve = (ip: string) => Promise<Decision>;

/**
 * Bind a reservation function to a PostgreSQL pool and private IP digest key.
 * Only "reserved" authorizes a provider call. An injected clock is for isolated tests.
 */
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

    const clientKey = createHmac("sha256", secret).update(ip).digest("hex");
    const now = clock ? sql`${clock.toISOString()}::timestamptz` : sql`statement_timestamp()`;
    const startedAt = performance.now();

    // Drizzle binds interpolated values as SQL parameters. The database clock, shared
    // across replicas, assigns both the UTC day and minute to this single attempt.
    // One atomic PostgreSQL statement serializes competing writers on each conflict key.
    // The IP bucket must admit the attempt before the shared daily ledger can be charged.
    const result = await db.execute<{ decision: Decision }>(sql`
      WITH stamp AS (
        SELECT instant,
               (instant AT TIME ZONE 'UTC')::date AS day,
               date_trunc('minute', instant, 'UTC') AS minute
        FROM (SELECT ${now} AS instant) AS source
      ), expired AS (
        DELETE FROM intake_limits
        WHERE bucket < (SELECT minute FROM stamp) - interval '1 hour'
      ), allowed AS (
        -- A sixth attempt returns no row. That prevents any daily reservation.
        INSERT INTO intake_limits (bucket, client_key, attempts)
        SELECT minute, ${clientKey}, 1 FROM stamp
        ON CONFLICT (bucket, client_key) DO UPDATE
          SET attempts = intake_limits.attempts + 1
          WHERE intake_limits.attempts < 5
        RETURNING 1
      ), status AS (
        -- Pause near midnight so an admitted call cannot straddle the budget reset.
        SELECT day, CASE
          WHEN NOT EXISTS (SELECT FROM allowed) THEN 'rate'
          WHEN day < ${intakeRate.checkedOn}::date
            OR day >= ${intakeRate.recheckBy}::date THEN 'unverified'
          WHEN (instant AT TIME ZONE 'UTC')::time >= time '23:59:00' THEN 'rollover'
          ELSE 'ready'
        END AS state
        FROM stamp
      ), booked AS (
        -- The conflict update checks remaining capacity while holding the day row lock.
        -- Two servers competing for the last reservation cannot both spend it.
        INSERT INTO intake_daily (billing_day, reserved_nano_usd)
        SELECT day, ${reservationNanoUsd} FROM status WHERE state = 'ready'
        ON CONFLICT (billing_day) DO UPDATE
          SET reserved_nano_usd = intake_daily.reserved_nano_usd + excluded.reserved_nano_usd
          WHERE intake_daily.reserved_nano_usd <= ${dailyLimitNanoUsd} - excluded.reserved_nano_usd
        RETURNING 1
      )
      SELECT CASE
        WHEN state <> 'ready' THEN state
        WHEN EXISTS (SELECT FROM booked) THEN 'reserved'
        ELSE 'budget'
      END AS decision
      FROM status
    `);

    // Never dispatch on an ambiguous commit or a long queue delay close to midnight.
    // All reservations, even timeouts, remain charged for the entire UTC day.
    if (performance.now() - startedAt > 10_000) {
      return "unverified";
    }
    return result.rows[0]?.decision ?? "unverified";
  };
}

// Neon accepts standard PostgreSQL connections. Never fall back to a process-local counter.
export function connectGuard(url: string, secret: string) {
  const pool = databasePool(url, 5, "Intake database connection unavailable.");
  return makeReserve(pool, secret);
}
