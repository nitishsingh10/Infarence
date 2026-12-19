import request from "supertest";
import { expect, it } from "vitest";
import { app } from "./app.ts";

it("reports health without requiring credentials", async () => {
  const response = await request(app).get("/health").expect(200);
  expect(response.body).toEqual({ status: "ok" });
});

const workload = {
  provider: "OpenAI",
  model: "gpt-5.4-mini-2026-03-17",
  monthlyRequests: 100_000,
  inputTokens: 1200,
  outputTokens: 300,
};

it("recomputes line items using server rates and sends exact decimal strings", async () => {
  const response = await request(app).post("/estimate").send(workload).expect(200);
  expect(response.body).toMatchObject({
    currency: "USD",
    input: { tokens: 120_000_000, nanoUsd: "90000000000" },
    output: { tokens: 30_000_000, nanoUsd: "135000000000" },
    totalNanoUsd: "225000000000",
  });
});

it("rejects client-supplied totals", async () => {
  await request(app).post("/estimate").send({ ...workload, totalNanoUsd: "0" }).expect(400);
});

it("identifies the invalid field", async () => {
  const result = await request(app).post("/estimate").send({ ...workload, inputTokens: -1 }).expect(400);
  expect(result.body.errors[0].field).toBe("inputTokens");
});

it("keeps malformed request contents out of errors", async () => {
  const result = await request(app).post("/estimate").type("json").send("{private").expect(400);
  expect(result.text).not.toContain("private");
});

it("caps JSON body size", async () => {
  await request(app).post("/estimate").send({ data: "x".repeat(4096) }).expect(413);
});
