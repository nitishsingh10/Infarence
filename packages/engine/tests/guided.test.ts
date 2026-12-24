// Pin the guide to hand calculations as well as the ordinary estimator's baseline.
import { describe, expect, it } from "vitest";
import { estimateGuided, guidedSchema, optimize, USD, type GuidedUsage } from "../src/index.ts";

const coding: GuidedUsage = {
  provider: "Google",
  model: "gemini-4-hydrogen",
  task: "Code generation",
  unitsPerMonth: 22,
  callsPerUnit: 18,
  tokensPerUnit: 62_000,
  inputPercent: 80,
};

describe("guided estimates", () => {
  it("prices 49,600 input and 12,400 output tokens without rounding per call or session", () => {
    // 49,600 × $1.50 + 12,400 × $7.50 per million = $0.1674 per session.
    const expected = (1674n * USD) / 10000n;
    const results = estimateGuided(coding);
    expect(results.map((item) => item.perUnit)).toEqual([expected / 2n, expected, expected * 2n]);
    for (const { rows, monthly, perUnit } of results) {
      expect(monthly).toBe(22n * perUnit);
      expect(optimize(rows).current).toBe(monthly);
      expect(rows.reduce((sum, row) => sum + row.monthlyRequests, 0)).toBe(396);
    }
  });

  it("keeps token and call totals exact for uneven and very large workloads", () => {
    const usage = { ...coding, callsPerUnit: 100000, unitsPerMonth: 10000, tokensPerUnit: 1200003 };
    for (const { rows, tokens } of estimateGuided(usage)) {
      expect(rows.length).toBeLessThanOrEqual(3);
      const sum = rows.reduce(
        (total, row) => total + row.monthlyRequests * (row.inputTokens + row.outputTokens),
        0,
      );
      expect(sum).toBe(tokens * usage.unitsPerMonth);
    }
  });

  it("keeps tiny charges until the display boundary and accepts zero output", () => {
    const results = estimateGuided({
      ...coding,
      tokensPerUnit: 2,
      callsPerUnit: 1,
      inputPercent: 100,
    });
    expect(results[0]!.perUnit).toBe((15n * USD) / 10000000n);
  });

  it.each([
    { provider: "OpenAI" },
    { model: "unknown" },
    { unitsPerMonth: 0 },
    { callsPerUnit: 1.5 },
    { inputPercent: 101 },
    { unitsPerMonth: 100000000 },
    { tokensPerUnit: 20 },
    // Even if the middle case fits, the high case must respect the output limit.
    { callsPerUnit: 1, tokensPerUnit: 200000 },
    { monthly: 12 },
  ])("rejects invalid or unbillable assumptions %o", (patch) => {
    expect(guidedSchema.safeParse({ ...coding, ...patch }).success).toBe(false);
  });
});

// A monthly total can be indivisible by both sessions and calls per session.
it("preserves monthly and per-request budgets through every scenario and ordinary pricing", () => {
  for (const tokenBasis of ["month", "call"] as const) {
    const results = estimateGuided({
      ...coding,
      tokenBasis,
      tokensPerUnit: 62001,
      unitsPerMonth: 12,
      callsPerUnit: 10,
    });
    for (const scenario of results) {
      const total = scenario.rows.reduce(
        (sum, row) => sum + row.monthlyRequests * (row.inputTokens + row.outputTokens),
        0,
      );
      expect(total).toBe(scenario.tokens * (tokenBasis === "month" ? 1 : 120));
      expect(optimize(scenario.rows).current).toBe(scenario.monthly);
    }
  }
});
