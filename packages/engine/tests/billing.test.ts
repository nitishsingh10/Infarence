// Checks exact token charges and compares the bounded search with exhaustive batch splits.

import { it, expect } from "vitest";
import { defaults, rowSchema, sample } from "../src/workloads.ts";
import { resolveModel } from "../src/catalog.ts";
import { USD, destination } from "../src/billing.ts";

// Use controlled bills where one request consumes exactly 1,000 input tokens.
const model = resolveModel("Anthropic", "claude-sonnet-5-5")!;
const row = {
  ...defaults,
  provider: model.provider,
  model: model.id,
  monthlyRequests: 1000,
  inputTokens: 1000,
  outputTokens: 0,
  prefix: 100,
};
const price = (changes: Partial<typeof row>) =>
  destination({ ...row, ...changes }, model, 1000, true);

// Independently check partial batching and stacking on eligible cache reads.
it("bills 500 requests online and 500 in batch", () => {
  expect(price({ delay: 50 }).best.total).toBe((USD * 15n) / 10n);
  // 500 writes at $2.50/M and 500 reads at $0.10/M, both half price.
  expect(price({ delay: 100, batchHit: 50 }).best.total).toBe((USD * 65n) / 100n);
});

// Compare a warm online cache to a batch where every request misses.
it("keeps warm online traffic when batching loses reuse", () => {
  expect(price({ delay: 100, onlineHit: 90 }).best.batches).toBe(0);
  expect(price({ onlineHit: 90 }).best.total).toBe((USD * 34n) / 100n);
});

// A high miss rate makes writes expensive. Even perfect reuse needs one initial write.
it("rejects costly writes and forces a cold start", () => {
  expect(price({ onlineHit: 5 }).best.total).toBe(2n * USD);
  expect(price({ onlineHit: 100 }).best.groups[0]?.writes).toBe(1000);
});

// Validate all sample rows, bounds and provider relationships at the shared boundary.
it("rejects invalid percentages, context, missing numbers and injected savings", () => {
  for (const valid of sample) {
    expect(rowSchema.safeParse(valid).success).toBe(true);
  }
  for (const change of [
    { delay: 101 },
    { prefix: -1 },
    { currentBatch: 10 },
    { provider: "Other" },
    { inputTokens: 1000001 },
    { outputTokens: 128001 },
    { monthlyRequests: undefined },
    { savings: 10 },
  ]) {
    expect(rowSchema.safeParse({ ...row, ...change }).success).toBe(false);
  }
});

// The higher tier starts strictly after 100k input, including cached tokens.
it("uses whole-request long pricing and separate peak assumptions", () => {
  const haiku = resolveModel("Anthropic", "claude-haiku-5-5")!;
  expect(destination({ ...row, inputTokens: 100000 }, haiku, 1000, false).start.total).toBe(
    10n * USD,
  );
  expect(destination({ ...row, inputTokens: 100001 }, haiku, 1000, false).start.total).toBe(
    (500005n * USD) / 10000n,
  );
  expect(
    destination({ ...row, offPeak: 50 }, resolveModel("DeepSeek", "deepseek-flash")!, 1000, false)
      .start.total,
  ).toBe((225n * USD) / 1000n);
});

// Controlled storage rates make a low-volume cache more expensive than plain processing.
it("skips expensive storage, including when there is only one request", () => {
  const storageModel = { ...model, cache: { ...model.cache!, storagePerMillionHour: 10 } };
  expect(destination({ ...row, onlineHit: 100 }, storageModel, 1000, true).best.total).toBe(
    2n * USD,
  );
  expect(
    destination({ ...row, onlineHit: 100 }, storageModel, 1, true).best.groups[0]?.prefix,
  ).toBe(0);
});

// Mistral bills complete 64-token blocks and never rebates the generated answer.
it("charges the unique suffix and output once on cache hits", () => {
  const large = resolveModel("Mistral", "mistral-large-4-0")!;
  const group = destination(
    { ...row, inputTokens: 150, outputTokens: 50, onlineHit: 100 },
    large,
    10,
    false,
  ).best.groups[0]!;
  expect(group).toMatchObject({
    ordinary: 220,
    reads: 1152,
    writes: 128,
    output: 500,
    outputRate: 2.1,
  });
});

// A known baseline cache already owns its savings. Reapplying the same settings is a no-op.
it("keeps an existing warm cache in the baseline", () => {
  const bill = price({ currentCache: true, onlineHit: 90 });
  expect(bill.start.total).toBe((USD * 34n) / 100n);
  expect(bill.best.total).toBe(bill.start.total);
});

// Eight online requests (four writes and four reads) plus two plain batches cost $0.0124.
it("retains the two-request optimum when a third request can wait", () => {
  const tune = (delay: number) =>
    destination({ ...row, delay, onlineHit: 50 }, model, 10, true).best;
  expect(tune(20).total).toBe((124n * USD) / 10000n);
  expect(tune(30).total).toBe(tune(20).total);
  expect(tune(30).batches).toBe(2);
});

// Independent exhaustive oracle in $0.00005 units for Sonnet's 1,000-token requests.
// Full-price plain, write and read costs are 40, 50 and 2 units, respectively.
it("matches every feasible split and never costs more as delay tolerance grows", () => {
  const requests = 517;
  for (const [onlineHit, batchHit, coldRequests] of [
    [63, 30, 1],
    [99, 97, 2],
    [100, 100, 2],
    [50, 0, 1],
    [71, 83, 3],
  ] as const) {
    const target = { ...model, cache: { ...model.cache!, coldRequests } };
    const units = (count: number, rate: number) => {
      const hits = Math.max(0, Math.min(count - coldRequests, Math.floor((count * rate) / 100)));
      return Math.min(40 * count, 50 * count - 48 * hits);
    };
    // Grow the exhaustive search one batch at a time and compare every integer delay setting.
    let cheapest = Infinity;
    let next = 0;
    let previous = 2n * USD;
    for (let delay = 0; delay <= 100; delay++) {
      for (; next <= Math.floor((requests * delay) / 100); next++) {
        cheapest = Math.min(
          cheapest,
          units(requests - next, onlineHit) + units(next, batchHit) / 2,
        );
      }
      const actual = destination({ ...row, onlineHit, batchHit, delay }, target, requests, true)
        .best.total;
      expect(actual).toBeLessThanOrEqual(previous);
      expect(actual).toBe((BigInt(cheapest) * USD) / 20000n);
      previous = actual;
    }
  }
});

// An odd cap at the volume limit still needs one fewer batch for a complete online hit pair.
it("finds an intermediate optimum at billion-request scale", () => {
  const volume = 999_999_998;
  const result = destination({ ...row, onlineHit: 50, delay: 50 }, model, volume, true);
  expect(result.best.batches).toBe(499_999_998);
  expect(result.evaluated).toBeLessThan(20);
});
