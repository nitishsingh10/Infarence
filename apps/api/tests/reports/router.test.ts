// Checks report privacy, database concurrency and email retries with a mocked transport.

import { readFile } from "node:fs/promises";
import express from "express";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { sample, USD, reportId, snapshot } from "@infarence/engine";
import { resend } from "../../src/reports/email.ts";
import { reportRouter } from "../../src/reports/router.ts";
import { reportStore } from "../../src/reports/store.ts";

// Route-level guards must operate before any database connection or paid provider call.
const origin = "http://localhost:3000";
const url = process.env.TEST_DATABASE_URL;
it("rejects untrusted origins, oversized requests and unavailable storage", async () => {
  const api = request(express().use("/reports", reportRouter({ origin })));
  await api.get("/reports/availability").expect(200, { contact: false, delivery: false });
  await api.post("/reports").set("Origin", "https://other.example").send({}).expect(403);
  await api
    .post("/reports")
    .send({ rows: ["a".repeat(70000)] })
    .expect(413);
  await api.post("/reports").send({}).expect(503);
  await api
    .post("/reports/" + crypto.randomUUID() + "/contact")
    .send({ company: "x".repeat(4500) })
    .expect(413);
  await api.get("/reports/1").expect(404);
});

// Never use DATABASE_URL. A random, temporary schema isolates every integration run.
describe.skipIf(!url)("report storage", () => {
  const schema = "reports_" + crypto.randomUUID().replaceAll("-", "");
  const admin = new pg.Client({ connectionString: url });
  const pool = new pg.Pool({ connectionString: url, options: "-c search_path=" + schema });
  const store = reportStore(pool, "t".repeat(32));
  const api = request(express().use("/reports", reportRouter({ origin, store })));
  beforeAll(async () => {
    if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
      throw new Error("Local test database required");
    }
    await admin.connect();
    await admin.query("CREATE SCHEMA " + schema);
    await pool.query(
      await readFile(new URL("../../migrations/0002_reports.sql", import.meta.url), "utf8"),
    );
  });
  afterAll(async () => {
    await pool.end();
    await admin.query("DROP SCHEMA " + schema + " CASCADE");
    await admin.end();
  });

  // A simultaneous retry can never replace an old result. Changing an input needs a new key.
  it("recomputes, deduplicates and reads a privacy-filtered report after edits", async () => {
    const data = {
      requestId: crypto.randomUUID(),
      rows: sample.map((row) => ({
        ...row,
        strategy: "Maximum savings",
        name: "private@example.org",
      })),
    };
    await api
      .post("/reports")
      .send({ ...data, savings: 42 })
      .expect(400);
    const results = await Promise.all(
      [1, 2].map(() => api.post("/reports").send(data).expect(201)),
    );
    const id = reportId.parse(results[0]!.body.id);
    expect(results[1]!.body.id).toBe(id);
    expect(id).not.toBe(data.requestId);
    const path = "/reports/" + id;
    const publicData = await api.get(path).expect(200);
    expect(publicData.text).not.toContain("private");
    expect(publicData.text).not.toContain(data.requestId);
    expect(publicData.body.summary.saving).toBe(String((53492n * USD) / 100n));
    const changed = { ...data, rows: [sample[0]] };
    await api.post("/reports").send(changed).expect(409);
    const copy = await api
      .post("/reports")
      .send({ ...changed, requestId: crypto.randomUUID() })
      .expect(201);
    expect(copy.body.id).not.toBe(id);
    await api.post(path + "/copied").expect(204);
    expect((await api.get(path)).body).toEqual(publicData.body);
    await api.get("/reports/" + crypto.randomUUID()).expect(404);
  });

  // Mock only the Resend transport. The HTTP routes and shared delivery lock use PostgreSQL.
  it("stores a private lead before delivery and retries failures with one stable key", async () => {
    const id = await store.save(crypto.randomUUID(), snapshot(sample));
    const path = "/reports/" + id;
    const lead = {
      email: "Test@Example.org",
      delivery: true,
      company: "PrivateCompany",
      role: "Engineer",
      band: "Under $1,000",
      followUp: true,
      alerts: false,
    };
    const send = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error("private provider error"))
      .mockResolvedValueOnce(Response.json({ id: "accepted-id" }));
    const mail = resend("fake", "reports@example.org", "https://example.org", send);
    const backend = request(express().use("/reports", reportRouter({ origin, store, mail })));
    await backend.get("/reports/availability").expect(200, { contact: true, delivery: true });
    const submit = () => backend.post(path + "/contact").send(lead);
    await submit().expect(200, { stored: true, delivery: "failed" });
    const retries = await Promise.all([submit(), submit()]);
    expect(retries.map((r) => r.body.delivery)).toContain("accepted");
    await submit().expect(200, { stored: true, delivery: "accepted" });
    expect(send).toHaveBeenCalledTimes(2);
    const options = send.mock.calls[0]![1]!;
    expect(options.headers).toEqual(send.mock.calls[1]![1]!.headers);
    expect(new Headers(options.headers).get("Idempotency-Key")).toMatch(/^infarence-report\//);
    expect(String(options.body)).toContain("https://example.org/r/" + id);
    expect(String(options.body)).not.toContain(lead.company);
    const stored = await pool.query(
      "SELECT email,follow_up,alerts,delivery FROM report_leads WHERE report_id=$1",
      [id],
    );
    expect(stored.rows).toEqual([
      { email: "test@example.org", follow_up: true, alerts: false, delivery: "accepted" },
    ]);
    const publicData = await backend.get(path).expect(200);
    for (const value of [
      "test@example.org",
      lead.company,
      lead.role,
      lead.band,
      "follow_up",
      "delivery",
    ]) {
      expect(publicData.text).not.toContain(value);
    }
  });

  // Use a separate limiter namespace to exercise unconfigured and opt-in-only flows.
  it("never claims delivery without a configured mailer and rejects invalid contacts", async () => {
    const isolated = reportStore(pool, "z".repeat(32));
    const backend = request(express().use("/reports", reportRouter({ origin, store: isolated })));
    await backend.get("/reports/availability").expect(200, { contact: true, delivery: false });
    const id = await isolated.save(crypto.randomUUID(), snapshot(sample));
    const path = "/reports/" + id + "/contact";
    const lead = { email: "alerts@example.org", delivery: false, alerts: true, followUp: false };
    await backend
      .post(path)
      .send({ ...lead, email: "wrong" })
      .expect(400);
    await backend
      .post(path)
      .send({ ...lead, extra: true })
      .expect(400);
    await backend.post(path).send(lead).expect(200, { stored: true, delivery: "not_requested" });
    await backend
      .post(path)
      .send({ ...lead, delivery: true })
      .expect(200, { stored: true, delivery: "unavailable" });
    await backend
      .post("/reports/" + crypto.randomUUID() + "/contact")
      .send(lead)
      .expect(404);
    await backend.post(path).send(lead).expect(429);
  });

  // Exhaust a real single-connection pool. All visitors should share one bounded check.
  it("bounds readiness while waiting for a pool slot and recovers after release", async () => {
    const blocked = new pg.Pool({
      connectionString: url,
      options: "-c search_path=" + schema,
      max: 1,
      connectionTimeoutMillis: 4000,
    });
    const store = reportStore(blocked, "r".repeat(32));
    const backend = request(express().use("/reports", reportRouter({ origin, store })));
    const client = await blocked.connect();
    try {
      try {
        const check = () =>
          backend
            .get("/reports/availability")
            .timeout(3000)
            .expect(200, { contact: false, delivery: false });
        await Promise.all([check(), check(), check()]);
        expect(blocked.waitingCount).toBe(1);
      } finally {
        client.release();
      }
      // Drain the original probe before requesting a fresh readiness result.
      await blocked.query("SELECT 1");
      await backend.get("/reports/availability").expect(200, { contact: true, delivery: false });
    } finally {
      await blocked.end();
    }
  });

  // Test the shared limit independently of the database connection that writes the report.
  it("limits concurrent contact attempts by network and operation", async () => {
    const decisions = await Promise.all(
      Array.from({ length: 12 }, () => store.allow("client", "contact")),
    );
    expect(decisions.filter(Boolean)).toHaveLength(5);
    expect(await store.allow("client", "save")).toBe(true);
    expect(await store.allow("other", "contact")).toBe(true);
  });
});

// A configured pool can fail before connecting. A configured mailer still needs a stored lead.
it("reports unavailable when the configured database refuses connections", async () => {
  const pool = new pg.Pool({ host: "127.0.0.1", port: 1, connectionTimeoutMillis: 500 });
  try {
    const store = reportStore(pool, "x".repeat(32));
    const mail = vi.fn(async () => true);
    const api = request(express().use("/reports", reportRouter({ origin, store, mail })));
    await api
      .get("/reports/availability")
      .timeout(2500)
      .expect(200, { contact: false, delivery: false });
    expect(mail).not.toHaveBeenCalled();
  } finally {
    await pool.end();
  }
});
