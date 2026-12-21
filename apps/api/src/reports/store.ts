// Persists immutable report snapshots, private leads and delivery claims in separate tables.

import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type pg from "pg";
import { databasePool } from "../database.ts";
import { serializeSnapshot, snapshotSchema, type Snapshot, type Contact } from "@infarence/engine";

// Use short database deadlines and keep connection errors out of public responses and logs.
export function connectReports(url: string, secret: string) {
  const pool = databasePool(url, 4, "Report database unavailable.");
  return reportStore(pool, secret);
}

/**
 * Bind storage operations to a pool. Drizzle parameterizes every interpolated value.
 * Each write uses one atomic statement. No transaction stays open during an email request.
 */
export function reportStore(pool: pg.Pool, secret: string) {
  const db = drizzle(pool);
  let readiness: Promise<boolean> | undefined;

  return {
    // Check connectivity and the reporting tables without reading or writing any rows.
    // The 1.5s deadline includes pool checkout, connection setup and query execution.
    ready() {
      if (readiness) {
        return readiness;
      }
      readiness = new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => resolve(false), 1500);
        // Keep sharing even a timed-out probe until pg settles it under the pool's own
        // connection and query deadlines. An outage cannot queue a probe per visitor.
        void pool
          .query("SELECT 1 FROM public_reports, report_leads, report_limits LIMIT 0")
          .then(
            () => resolve(true),
            () => resolve(false),
          )
          .finally(() => {
            clearTimeout(timer);
            readiness = undefined;
          });
      });
      return readiness;
    },

    // Admit at most five contact attempts or ten saves/copy events in each shared IP minute.
    async allow(ip: string, action: "contact" | "save" | "copy") {
      if (!ip || secret.length < 32) {
        return false;
      }

      const clientKey = createHmac("sha256", secret)
        .update("reports/" + action + "/" + ip)
        .digest("hex");
      const attemptLimit = action === "contact" ? 5 : 10;

      const result = await db.execute(sql`
        WITH expired AS (
          DELETE FROM report_limits WHERE bucket < now() - interval '1 hour'
        )
        INSERT INTO report_limits (bucket, client_key, attempts)
        VALUES (date_trunc('minute', now()), ${clientKey}, 1)
        ON CONFLICT (bucket, client_key) DO UPDATE
          SET attempts = report_limits.attempts + 1
          WHERE report_limits.attempts < ${attemptLimit}
        RETURNING 1
      `);
      return result.rows.length === 1;
    },

    // Replaying the same save returns its original link. Different contents cannot mutate it.
    async save(requestId: string, data: Snapshot) {
      const payload = serializeSnapshot(data);
      const result = await db.execute<{ id: string }>(sql`
        INSERT INTO public_reports (request_id, snapshot)
        VALUES (${requestId}, ${payload}::jsonb)
        ON CONFLICT (request_id) DO UPDATE
          SET request_id = excluded.request_id
          WHERE public_reports.snapshot = excluded.snapshot
        RETURNING id
      `);
      return result.rows[0]?.id;
    },

    // Project twice, once in SQL and again against the allowlist. Never join the private table.
    async read(id: string) {
      const result = await db.execute<{ snapshot: unknown }>(sql`
        SELECT snapshot FROM public_reports WHERE id = ${id}`);
      const record = result.rows[0];
      return record ? snapshotSchema.parse(record.snapshot) : null;
    },

    // The save, first successful clipboard copy and lead timestamps are the only funnel events.
    async copied(id: string) {
      await db.execute(sql`
        UPDATE public_reports SET first_copy_at = now()
        WHERE id = ${id} AND first_copy_at IS NULL
      `);
    },

    // Deduplicate on the normalized address and public report. A later link request must
    // never opt someone into marketing or remove their previous explicit call request.
    async capture(id: string, lead: Contact) {
      const result = await db.execute<{ id: string }>(sql`
        INSERT INTO report_leads (
          report_id, email, company, role, spend_band, follow_up, alerts, delivery_requested
        )
        SELECT id, ${lead.email}, ${lead.company || null}, ${lead.role || null},
               ${lead.band ?? null}, ${lead.followUp}, ${lead.alerts}, ${lead.delivery}
        FROM public_reports
        WHERE id = ${id}
        ON CONFLICT (report_id, email) DO UPDATE SET
          company = coalesce(excluded.company, report_leads.company),
          role = coalesce(excluded.role, report_leads.role),
          spend_band = coalesce(excluded.spend_band, report_leads.spend_band),
          follow_up = report_leads.follow_up OR excluded.follow_up,
          alerts = report_leads.alerts OR excluded.alerts,
          delivery_requested = report_leads.delivery_requested OR excluded.delivery_requested
        RETURNING id
      `);
      return result.rows[0]?.id;
    },

    // Claim delivery in one atomic update. Reuse the same provider key after failure or
    // a crashed process, and stop before Resend's 24-hour deduplication window expires.
    async claim(id: string) {
      const result = await db.execute(sql`
        UPDATE report_leads
        SET delivery = 'sending',
            first_attempt = coalesce(first_attempt, now()),
            last_attempt = now()
        WHERE id = ${id}
          AND delivery_requested
          AND delivery <> 'accepted'
          AND (first_attempt IS NULL OR first_attempt > now() - interval '23 hours')
          AND (delivery <> 'sending' OR last_attempt < now() - interval '1 minute')
        RETURNING id
      `);
      if (result.rows.length) {
        return "claimed";
      }

      // Only the writer that won the claim may send. Others read its delivery status.
      const state = await db.execute<{ status: "accepted" | "expired" | "pending" }>(sql`
        SELECT CASE
          WHEN delivery = 'accepted' THEN 'accepted'
          WHEN first_attempt <= now() - interval '23 hours' THEN 'expired'
          ELSE 'pending'
        END AS status
        FROM report_leads
        WHERE id = ${id}
      `);
      return state.rows[0]?.status ?? "pending";
    },

    // Acceptance is terminal even when an older network request finishes late.
    async finish(id: string, accepted: boolean) {
      await db.execute(sql`
        UPDATE report_leads
        SET delivery = ${accepted ? "accepted" : "failed"}
        WHERE id = ${id} AND delivery <> 'accepted'
      `);
    },
  };
}

export type ReportStore = ReturnType<typeof reportStore>;
