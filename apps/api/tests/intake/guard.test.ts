// Tests shared budget reservations and simultaneous requests against disposable PostgreSQL.

import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { it, expect } from "vitest";
import { makeReserve } from "../../src/intake/guard.ts";
import { dailyLimitNanoUsd, reservationNanoUsd } from "../../src/intake/rates.ts";

// Use only the explicitly isolated local test instance. A separate schema protects unrelated data.
const url = process.env.TEST_DATABASE_URL;
it.skipIf(!url)(
  "serializes concurrent reservations across pools, caps IP attempts and rolls over at UTC midnight",
  async () => {
    if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
      throw new Error("Use an isolated local PostgreSQL instance.");
    }
    const schema = "test_" + randomUUID().replaceAll("-", "");
    const admin = new pg.Client({ connectionString: url });
    await admin.connect();
    const pools = [0, 1].map(
      () => new pg.Pool({ connectionString: url, options: "-c search_path=" + schema, max: 6 }),
    );
    const db = pools[0]!;
    const at = (time: string, i = 0) => makeReserve(pools[i % 2]!, "x".repeat(32), new Date(time));
    try {
      await admin.query("CREATE SCHEMA " + schema);
      await db.query(
        await readFile(new URL("../../migrations/0001_intake.sql", import.meta.url), "utf8"),
      );

      // Twelve different clients race for the very last affordable attempt.
      await db.query("INSERT INTO intake_daily VALUES ('2026-12-20',$1)", [
        dailyLimitNanoUsd - reservationNanoUsd,
      ]);
      const results = await Promise.all(
        Array.from({ length: 12 }, (_, i) => at("2026-12-20T23:58:59Z", i)("10.0.0." + i)),
      );
      expect(results.filter((r) => r === "reserved")).toHaveLength(1);
      expect(results.filter((r) => r === "budget")).toHaveLength(11);
      expect(
        (await db.query("SELECT reserved_nano_usd FROM intake_daily")).rows[0].reserved_nano_usd,
      ).toBe("5000000000");

      // Pause dispatch before midnight, then allow exactly five concurrent calls per IP per minute.
      expect(await at("2026-12-20T23:59:20Z")("client")).toBe("rollover");
      const same = await Promise.all(
        Array.from({ length: 12 }, (_, i) => at("2026-12-21T00:00:01Z", i)("client")),
      );
      expect(same.filter((r) => r === "reserved")).toHaveLength(5);
      expect(same.filter((r) => r === "rate")).toHaveLength(7);
      expect(await at("2026-12-21T00:01:00Z")("client")).toBe("reserved");
      const next = await db.query(
        "SELECT reserved_nano_usd FROM intake_daily WHERE billing_day='2026-12-21'",
      );
      expect(Number(next.rows[0].reserved_nano_usd)).toBe(6 * reservationNanoUsd);
      expect(await at("2027-01-19T12:00:00Z")("client")).toBe("unverified");
    } finally {
      // Remove only the random test schema and close every connection.
      await Promise.all(pools.map((pool) => pool.end()));
      await admin.query("DROP SCHEMA " + schema + " CASCADE");
      await admin.end();
    }
  },
  20000,
);
