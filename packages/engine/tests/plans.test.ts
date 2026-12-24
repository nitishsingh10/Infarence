// Checks allocation decisions, savings reconciliation and strict contact thresholds.

import { it, expect } from "vitest";
import { catalog, nextAction, optimize } from "../src/plans.ts";
import { defaults, sample, suggestCacheHitRate, type Row } from "../src/workloads.ts";
import { models, resolveModel, type Model } from "../src/catalog.ts";
import { USD } from "../src/billing.ts";

// Controlled, non-production rates make 100 million input tokens cost exactly $100 or $60.
const first: Model = { ...models[0]!, online: { input: 1, output: 1 }, batch: null, cache: null };
const other: Model = {
  ...models[1]!,
  small: true,
  online: { input: 0.6, output: 1 },
  batch: { input: 0.4, output: 1 },
  cache: { ...models[1]!.cache!, minimum: 1024 },
};
const row: Row = {
  ...defaults,
  // These fixtures test price competition without benchmark restrictions.
  strategy: "Maximum savings",
  provider: first.provider,
  model: first.id,
  inputTokens: 1000,
  outputTokens: 0,
  prefix: 100,
  delay: 50,
  onlineHit: 100,
};
const run = (changes: Partial<Row> = {}, choices = [first, other]) =>
  optimize([{ ...row, ...changes }], { ...catalog, models: choices });

// Verify the brief independently. The replacement's 1,024-token minimum rules out reuse.
it("reconciles $100 → $60 → $50 with no double counting and a separate $10 commitment", () => {
  const report = run();
  const w = report.analyses[0]!.winner!;
  expect([report.current, w.allocated, w.batched, w.total]).toEqual(
    [100n, 60n, 50n, 50n].map((n) => n * USD),
  );
  expect(w.contributions).toEqual({
    Switching: 40n * USD,
    Routing: 0n,
    Batching: 10n * USD,
    Caching: 0n,
  });
  expect(report.summary).toMatchObject({
    saving: 50n * USD,
    annual: 600n * USD,
    commitment: 10n * USD,
    committed: 40n * USD,
  });
});

// A pilot remains illustrative until confirmed, even when it would win.
it("conserves integer requests and never credits both routing and switching", () => {
  const trial = run({ allowSwitch: false }).analyses[0]!;
  expect(trial.winner?.kind).toBe("keep");
  expect(trial.pilot?.total).toBe(85n * USD);
  const confirmed = run({ allowSwitch: false, confirmed: true, monthlyRequests: 100003 })
    .analyses[0]!.winner!;
  expect(confirmed.parts.map((p) => p.best.requests)).toEqual([70003, 30000]);
  expect(confirmed.contributions.Switching).toBe(0n);
  expect(run({ easy: 0 }).analyses[0]!.pilot).toBeNull();
});

// Negotiated rates remain attached only to retained traffic.
it("does not resell existing discounts or stack the commercial offer", () => {
  const r = run({ discount: 60 });
  expect(r.current).toBe(40n * USD);
  expect(r.summary).toMatchObject({ saving: 0n, commitment: 0n });
  expect(run({ discount: 50 }).analyses[0]!.winner?.kind).toBe("keep");
  const existing = run({ model: other.id, currentBatch: 50 });
  expect(existing.summary?.saving).toBe(0n);
});

// A mandatory upgrade can increase cost. Both routing destinations must qualify.
it("preserves negative changes and blocks incomplete totals", () => {
  const upgrade = run({ model: other.id, preference: "Must stay frontier", confirmed: true });
  expect(upgrade.summary?.saving).toBe(-40n * USD);
  expect(upgrade.analyses[0]?.plans.map((p) => p.kind)).toEqual(["switch"]);
  const blocked = run({ model: other.id, preference: "Must stay frontier", allowSwitch: false });
  expect(blocked.current).toBe(60n * USD);
  expect(blocked.summary).toBeNull();
});

// A cheaper destination with incompatible limits cannot win.
it("filters context, output, and incompatible batch cache rates", () => {
  expect(run({}, [first, { ...other, context: 900 }]).analyses[0]!.winner?.kind).toBe("keep");
  expect(
    run({ outputTokens: 20 }, [first, { ...other, maxOutput: 10 }]).analyses[0]!.winner?.kind,
  ).toBe("keep");
  const restricted = { ...other, cache: { ...other.cache!, minimum: 1, batchCompatible: false } };
  const w = run({ delay: 100, batchHit: 100, onlineHit: 0 }, [first, restricted]).analyses[0]!
    .winner!;
  expect(w.total).toBe(40n * USD);
  expect(w.target.groups[0]?.reads).toBe(0);
});

// Sweep real scenarios and verify both the bill identity and inclusion of the tagging job.
it("sums before rounding and changes only tagging when delay tolerance changes", () => {
  const priceOnly = sample.map((item): Row => ({ ...item, strategy: "Maximum savings" }));
  const r = optimize(priceOnly);
  const live = optimize(priceOnly.map((s) => ({ ...s, delay: 0 })));
  expect(live.analyses[0]?.winner?.total).toBe(r.analyses[0]?.winner?.total);
  expect(live.summary!.optimized - r.summary!.optimized).toBe(25n * USD);
  for (const model of models) {
    const test = optimize([
      ...sample,
      {
        ...defaults,
        strategy: "Maximum savings",
        model: model.id,
        provider: model.provider,
        confirmed: true,
        delay: 41,
        prefix: 100,
        onlineHit: 79,
        discount: 7,
      },
    ]);
    const s = test.summary!;
    expect(s.contributions.reduce((sum, c) => sum + c.value, 0n)).toBe(test.current - s.optimized);
    expect(s.committed + s.commitment).toBe(s.optimized);
  }
});

// Exact thresholds stay in the ordinary report path.
it("uses strict thresholds without rounding", () => {
  expect([50n * USD - 1n, 50n * USD, 1000n * USD, 1000n * USD + 1n].map(nextAction)).toEqual([
    "alerts",
    "report",
    "report",
    "call",
  ]);
});

// Existing discounts stay on retained requests. Only the published-rate segment is eligible.
it("applies commitment to only the new destination of a mixed-rate route", () => {
  const r = run({ discount: 20, allowSwitch: false, confirmed: true });
  expect(r.summary).toMatchObject({
    optimized: 71n * USD,
    commitment: 3n * USD,
    committed: 68n * USD,
  });
});

// A batch can make a more expensive allocation worthwhile. Show the loss rather than hiding it.
it("shows negative switching value when losing a negotiated rate", () => {
  const w = run({ discount: 45 }).analyses[0]!.winner!;
  expect(w.contributions.Switching).toBe(-5n * USD);
  expect(w.contributions.Batching).toBe(10n * USD);
  expect(w.saving).toBe(5n * USD);
});

// Do not rank two hosts of the same underlying release as distinct models.
it("deduplicates hosts in the comparison while pricing both endpoints", () => {
  const a = optimize([{ ...defaults, strategy: "Maximum savings" }]).analyses[0]!;
  expect(a.checks.filter((c) => c.model.family === "deepseek-flash")).toHaveLength(2);
  expect(a.alternatives.filter((p) => p.target.model.family === "deepseek-flash")).toHaveLength(1);
});

// A positive batching contribution can mean fewer batches when online reuse is stronger.
it("explains the $49.50 to $34.00 reversal using the actual batch counts", () => {
  const a = optimize([
    {
      ...sample[0]!,
      inputTokens: 1000,
      outputTokens: 0,
      prefix: 100,
      delay: 50,
      currentBatch: 50,
      currentCache: true,
      onlineHit: 90,
      batchHit: 50,
    },
  ]).analyses[0]!;
  // 50M online tokens cost $17 and 50M batch tokens cost $32.50. All online costs $34.
  expect(a.baseline.batches).toBe(50_000);
  expect(a.baseline.total).toBe((4950n * USD) / 100n);
  expect(a.winner?.target.batches).toBe(0);
  expect(a.winner?.total).toBe(34n * USD);
  expect(a.winner?.contributions.Batching).toBe((1550n * USD) / 100n);
  expect(a.reason).toContain("50,000 requests from batch to online");
  expect(a.reason).toContain("cache");
});

// More batches and a cache-only change must never produce the reversal message.
it("distinguishes a batch increase from unchanged batch volume", () => {
  const more = optimize([{ ...sample[0]!, prefix: 0, currentBatch: 20, delay: 50 }]).analyses[0]!;
  expect(more.reason).toContain("30,000 requests from online to batch");
  const same = optimize([sample[0]!]).analyses[0]!;
  expect(same.reason).toContain("prefix reuse");
  expect(same.reason).not.toContain("batch");
});

// Suggest realistic cache hit rates from traffic frequency, burstiness and provider TTL.
it("estimates cache hit rates from traffic volume, pattern and provider TTL", () => {
  const anthropic = resolveModel("Anthropic", "claude-sonnet-5-6")!;
  const openai = resolveModel("OpenAI", "gpt-6.2-sol")!;
  expect(suggestCacheHitRate(1000, anthropic, false, "steady")).toBe(0);
  expect(suggestCacheHitRate(100_000, anthropic, false, "steady")).toBeGreaterThan(70);
  const steadyOpenAi = suggestCacheHitRate(10_000, openai, false, "steady");
  const burstOpenAi = suggestCacheHitRate(10_000, openai, false, "burst");
  expect(steadyOpenAi).toBeGreaterThan(burstOpenAi);
});

// Scheduled price changes apply based on the effective date passed to optimize.
it("switches Gemini 4 cache write rates on 2027-01-12", () => {
  const row: Row = {
    ...defaults,
    provider: "Google",
    model: "gemini-4-carbon",
    allowSwitch: false,
    inputTokens: 10_000,
    outputTokens: 100,
    prefix: 100,
    onlineHit: 50,
  };
  const before = optimize([row], undefined, "2027-01-11").analyses[0]!.winner!;
  const onDate = optimize([row], undefined, "2027-01-12").analyses[0]!.winner!;
  expect(onDate.total).toBeGreaterThan(before.total);
});
