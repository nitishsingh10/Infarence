import { readFile } from "node:fs/promises";
import express from "express";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sample, USD, reportId } from "@infarence/engine";
import { reportRouter } from "./router.ts";
import { reportStore } from "./store.ts";

// Route-level guards must operate before any database connection or paid provider call.
const origin = "http://localhost:3000";
const url = process.env.TEST_DATABASE_URL;
it("rejects untrusted origins, oversized requests and unavailable storage", async () => {
  const api = request(express().use("/reports", reportRouter({ origin })));
  await api.post("/reports").set("Origin", "https://other.example").send({}).expect(403);
  await api
    .post("/reports")
    .send({ rows: ["a".repeat(70000)] })
    .expect(413);
  await api.post("/reports").send({}).expect(503);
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
    if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname))
      throw new Error("Local test database required");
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
      rows: sample.map((row) => ({ ...row, name: "private@example.org" })),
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
