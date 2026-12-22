// Protects the original single-model contract through the public package entry point.

import { describe, expect, it } from "vitest";
import { estimateMonthlyCost, price, workloadSchema } from "../src/index.ts";

// Lock the original example to its verified price snapshot.
const example = {
  provider: price.provider,
  model: price.model,
  monthlyRequests: 100_000,
  inputTokens: 1_200,
  outputTokens: 300,
};

// Exercise the legacy baseline independently of optimization.
describe("monthly text bill", () => {
  it("matches the hand calculation for 100,000 requests", () => {
    // 120 million × $0.75 = $90. 30 million × $4.50 = $135.
    const bill = estimateMonthlyCost(example, price);
    expect(bill.input).toEqual({ tokens: 120_000_000, nanoUsd: 90_000_000_000n });
    expect(bill.output).toEqual({ tokens: 30_000_000, nanoUsd: 135_000_000_000n });
    expect(bill.totalNanoUsd).toBe(225_000_000_000n);
  });

  // Retain sub-cent amounts for later aggregation.
  it("keeps fractions of a cent until display", () => {
    const row = { ...example, monthlyRequests: 1, inputTokens: 1, outputTokens: 1 };
    expect(estimateMonthlyCost(row, price).totalNanoUsd).toBe(5_250n);
  });

  // A zero-length completion must not add output charges.
  it("charges only for input when there is no output", () => {
    expect(estimateMonthlyCost({ ...example, outputTokens: 0 }, price).totalNanoUsd).toBe(
      90_000_000_000n,
    );
  });

  // Missing traffic and idle traffic have different meanings.
  it("accepts a known zero volume and rejects missing volume", () => {
    const row = workloadSchema.parse({ ...example, monthlyRequests: 0 });
    expect(estimateMonthlyCost(row, price).totalNanoUsd).toBe(0n);
    expect(workloadSchema.safeParse({ ...example, monthlyRequests: undefined }).success).toBe(
      false,
    );
  });

  // Exercise maximum safe token volume with a total beyond safe numeric precision.
  it("accepts the exact context and output limits at maximum volume", () => {
    const row = workloadSchema.parse({
      ...example,
      monthlyRequests: 1_000_000_000,
      inputTokens: 272_000,
      outputTokens: 128_000,
    });
    expect(estimateMonthlyCost(row, price).totalNanoUsd).toBe(780_000_000_000_000_000n);
  });

  // Invalid limits, pairs and browser-supplied rates must all fail.
  it.each([
    { inputTokens: 0 },
    { inputTokens: 399_701 },
    { outputTokens: 128_001 },
    { monthlyRequests: -1 },
    { monthlyRequests: 1_000_000_001 },
    { outputTokens: 0.5 },
    { provider: "Other" },
    { model: "unknown" },
    { price: 0 },
  ])("rejects invalid or untrusted fields %j", (changes) => {
    expect(workloadSchema.safeParse({ ...example, ...changes }).success).toBe(false);
  });
});
