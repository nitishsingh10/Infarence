import { createHmac } from "node:crypto";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { serializeSnapshot, snapshotSchema, type Snapshot } from "@infarence/engine";

// Use short database deadlines and keep connection errors out of public responses and logs.
export function connectReports(url: string, secret: string) {
  const pool = new pg.Pool({
    connectionString: url,
    max: 4,
    connectionTimeoutMillis: 5000,
    statement_timeout: 5000,
    query_timeout: 8000,
  });
  pool.on("error", () => console.error("Report database unavailable."));
  return reportStore(pool, secret);
}

export function reportStore(pool: pg.Pool, secret: string) {
  const db = drizzle(pool);
  return {
    // Admit at most five contact attempts or ten saves/copy events in each shared IP minute.
    async allow(ip: string, action: "contact" | "save" | "copy") {
      if (!ip || secret.length < 32) return false;
      const key = createHmac("sha256", secret)
        .update("reports/" + action + "/" + ip)
        .digest("hex");
      const result = await db.execute(sql`
        WITH expired AS (DELETE FROM report_limits WHERE bucket < now()-interval '1 hour')
        INSERT INTO report_limits (bucket,client_key,attempts)
        VALUES(date_trunc('minute',now()),${key},1)
        ON CONFLICT (bucket,client_key) DO UPDATE
          SET attempts=report_limits.attempts+1
          WHERE report_limits.attempts < ${action === "contact" ? 5 : 10}
        RETURNING 1`);
      return result.rows.length === 1;
    },
    // Replaying the same save returns its original link. Different contents cannot mutate it.
    async save(requestId: string, data: Snapshot) {
      const payload = serializeSnapshot(data);
      const result = await db.execute<{ id: string }>(sql`
        INSERT INTO public_reports (request_id,snapshot) VALUES (${requestId},${payload}::jsonb)
        ON CONFLICT (request_id) DO UPDATE SET request_id=excluded.request_id
          WHERE public_reports.snapshot=excluded.snapshot
        RETURNING id`);
      return result.rows[0]?.id;
    },
    // Project twice, once in SQL and again against the allowlist. Never join the private table.
    async read(id: string) {
      const result = await db.execute<{ snapshot: unknown }>(sql`
        SELECT snapshot FROM public_reports WHERE id=${id}`);
      const record = result.rows[0];
      return record ? snapshotSchema.parse(record.snapshot) : null;
    },
    // The save, first successful clipboard copy and lead timestamps are the only funnel events.
    async copied(id: string) {
      await db.execute(sql`UPDATE public_reports SET first_copy_at=now()
        WHERE id=${id} AND first_copy_at IS NULL`);
    },
  };
}
export type ReportStore = ReturnType<typeof reportStore>;
