// Exercises the Express calculation contracts without a running HTTP service.

import { sample, USD } from "@infarence/engine";
import request from "supertest";
import { expect, it } from "vitest";
import { app } from "../src/app.ts";

// Ensure health probes work before credentials are configured.
it("reports health without requiring credentials", async () => {
  const response = await request(app).get("/health").expect(200);
  expect(response.body).toEqual({ status: "ok" });
});

// Standard text usage with a hand-calculated $225 total.
const workload = {
  provider: "OpenAI",
  model: "gpt-5.4-mini-2026-03-17",
  monthlyRequests: 100_000,
  inputTokens: 1200,
  outputTokens: 300,
};

// Verify exact serialization of all currency fields.
it("recomputes line items using server rates and sends exact decimal strings", async () => {
  const response = await request(app).post("/estimate").send(workload).expect(200);
  expect(response.body).toMatchObject({
    currency: "USD",
    input: { tokens: 120_000_000, nanoUsd: "90000000000" },
    output: { tokens: 30_000_000, nanoUsd: "135000000000" },
    totalNanoUsd: "225000000000",
  });
});

// Catch attempts to override computed amounts.
it("rejects client-supplied totals", async () => {
  await request(app)
    .post("/estimate")
    .send({ ...workload, totalNanoUsd: "0" })
    .expect(400);
});

// Point validation failures back to the affected input.
it("identifies the invalid field", async () => {
  const result = await request(app)
    .post("/estimate")
    .send({ ...workload, inputTokens: -1 })
    .expect(400);
  expect(result.body.errors[0].field).toBe("inputTokens");
});

// Exercise malformed JSON without disclosing the payload.
it("keeps malformed request contents out of errors", async () => {
  const result = await request(app).post("/estimate").type("json").send("{private").expect(400);
  expect(result.text).not.toContain("private");
});

// Ensure the legacy route enforces its own smaller size limit.
it("caps JSON body size", async () => {
  await request(app)
    .post("/estimate")
    .send({ data: "x".repeat(4096) })
    .expect(413);
});

// Protect the server boundary with the same scenario used for the browser walkthrough.
it("returns exact aggregate amounts and separates commitment", async () => {
  const response = await request(app).post("/optimize").send(sample).expect(200);
  expect(response.headers["cache-control"]).toBe("no-store");
  expect(response.body.current).toBe((1270n * USD).toString());
  expect(response.body.analyses[1].winner.total).toBe((195n * USD).toString());
  const maximum = await request(app)
    .post("/optimize")
    .send(sample.map((row) => ({ ...row, strategy: "Maximum savings" })))
    .expect(200);
  expect(maximum.body.analyses[1].winner.total).toBe((25n * USD).toString());
});

// Row indices and field names must reach the client for targeted corrections.
it("rejects invented discounts outside the bounds and extra result fields", async () => {
  const result = await request(app)
    .post("/optimize")
    .send([sample[0], { ...sample[1], discount: 101 }])
    .expect(400);
  expect(result.body.errors[0].path).toEqual([1, "discount"]);
  await request(app)
    .post("/optimize")
    .send([{ ...sample[0], tier: 3 }])
    .expect(400);
  await request(app).post("/optimize").send([]).expect(400);
});

// Recompute app and performance gates server-side even for a confirmed pilot.
// A client cannot supply its own evidence to make an ineligible model cheaper.
it("enforces editor restrictions and rejects forged benchmark assessments", async () => {
  const row = {
    ...sample[0]!,
    provider: "Google",
    model: "gemini-4-hydrogen",
    application: "Antigravity",
    task: "Agentic / multi-step",
    monthlyRequests: 360,
    inputTokens: 19200,
    outputTokens: 4800,
    prefix: 0,
    confirmed: true,
    allowSwitch: true,
    strategy: "Maximum savings",
  };
  const response = await request(app).post("/optimize").send([row]).expect(200);
  const analysis = response.body.analyses[0];
  expect(analysis.winner.kind).toBe("keep");
  expect(analysis.pilot).toBeNull();
  expect(analysis.winner.proof.assessment.comparison).toContain("53.53%");
  expect(analysis.rejected).toContainEqual(
    expect.objectContaining({
      model: "deepseek-flash",
      reason: expect.stringContaining("Antigravity"),
    }),
  );
  await request(app)
    .post("/optimize")
    .send([{ ...row, assessment: { comparison: "100%" } }])
    .expect(400);
});

// Exercise a mixed request through Express. The two rows with the same combined
// task must keep their own evaluation, source and units in the JSON response.
it("returns the correct benchmark and score for each workload in a single preview", async () => {
  const hydrogen = {
    ...sample[0]!,
    provider: "Google",
    model: "gemini-4-hydrogen",
    application: "Antigravity",
    strategy: "Preserve current capability",
  };
  const rows = [
    { ...hydrogen, task: "Chat" },
    { ...hydrogen, task: "Classification / extraction" },
    { ...hydrogen, task: "Summarisation" },
    { ...hydrogen, task: "RAG / Q&A" },
    {
      ...sample[0]!,
      provider: "OpenAI",
      model: "gpt-6-luna",
      task: "Classification / extraction",
      strategy: "Preserve current capability",
    },
  ];
  const response = await request(app).post("/optimize").send(rows).expect(200);
  const expected = [
    ["80.60%", "/multichallenge"],
    ["8.42/10", "/topic-section-assignment/"],
    ["7.72/10", "/structured-content-summarization/"],
    ["78.70%", "/facts-leaderboard"],
    ["7.68/10", "/atomic-fact-claim-extraction/"],
  ] as const;
  expect(response.body.analyses).toHaveLength(expected.length);
  expected.forEach(([score, path], index) => {
    const assessment = response.body.analyses[index].winner.proof.assessment;
    expect(assessment.comparison).toContain(score);
    expect(assessment.benchmarkSource).toContain(path);
  });
});
