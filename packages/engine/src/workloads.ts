// Defines billable rows, provider limits and the sample used by the interactive estimator.

import { z } from "zod";
import { resolveModel, type Model } from "./catalog.ts";
import { applications, strategies } from "./capability.ts";
import { tasks, preferences } from "./quality.ts";
import { integerInRange, maximumMonthlyRequests } from "./validation.ts";

// Percentages are whole points. The batch optimizer relies on this discrete range.
const percent = integerInRange(0, 100);

export const trafficPatterns = ["steady", "burst"] as const;
export type TrafficPattern = (typeof trafficPatterns)[number];

export const rowFields = z.strictObject({
  name: z.string().trim().min(1, "Name this workload.").max(60),
  provider: z.string(),
  model: z.string(),
  task: z.enum(tasks),
  preference: z.enum(preferences),
  // Legacy clients did not declare an editor or authorize a capability drop.
  strategy: z.enum(strategies).default(strategies[0]),
  application: z.enum(applications).default(applications[0]),
  trafficPattern: z.enum(trafficPatterns).default("steady"),
  monthlyRequests: integerInRange(0, maximumMonthlyRequests),
  inputTokens: integerInRange(1, 1_050_000),
  outputTokens: integerInRange(0, 384_000),
  prefix: percent,
  delay: percent,
  onlineHit: percent,
  batchHit: percent,
  currentBatch: percent,
  currentCache: z.boolean(),
  discount: percent,
  allowSwitch: z.boolean(),
  easy: percent,
  confirmed: z.boolean(),
  offPeak: percent,
});

export type Row = Readonly<z.infer<typeof rowFields>>;

// Apply context limits to both the selected host and all potentially cheaper replacements.
export function capacity(row: Row, model: Model) {
  if (row.outputTokens > model.maxOutput) {
    return "Output limit " + model.maxOutput.toLocaleString("en-US") + " tokens.";
  }
  if (row.inputTokens > model.maxInput) {
    return "Input limit " + model.maxInput.toLocaleString("en-US") + " tokens.";
  }
  if (row.inputTokens + row.outputTokens > model.context) {
    return "Combined limit " + model.context.toLocaleString("en-US") + " tokens.";
  }
  return null;
}

/**
 * Estimate a realistic prompt-cache hit rate (0-90%) from monthly volume, traffic
 * pattern and the provider's retention window (TTL). Users can override it freely.
 */
export function suggestCacheHitRate(
  monthlyRequests: number,
  model: Model,
  batch = false,
  pattern: TrafficPattern = "steady",
) {
  const cache = model.cache;
  if (!cache || (batch && !cache.batchCompatible) || monthlyRequests <= 1) {
    return 0;
  }
  // 30 days = 43,200 minutes. Steady arrival spaces requests evenly across windows;
  // occasional bursts lose short TTLs between sessions.
  const windowsPerMonth = 43_200 / Math.max(1, cache.ttlMinutes);
  const requestsPerWindow = monthlyRequests / windowsPerMonth;
  if (requestsPerWindow <= 1.05) {
    return 0;
  }
  const reuseFactor = pattern === "burst" ? 0.3 : 0.85;
  const maxRate = pattern === "burst" ? (cache.ttlMinutes >= 60 ? 75 : 55) : 90;
  const hitShare = 1 - Math.exp(-(requestsPerWindow - 1) * reuseFactor);
  return Math.max(0, Math.min(maxRate, Math.round(hitShare * maxRate)));
}

// Reduce reusable input to complete cache blocks. Output never increases eligibility.
export function prefixTokens(row: Row, model: Model) {
  const cache = model.cache;
  if (!cache) {
    return 0;
  }

  // A switch can change both the cache block size and its minimum reusable prefix.
  const completeBlocks = Math.floor((row.inputTokens * row.prefix) / (100 * cache.step));
  const tokens = completeBlocks * cache.step;
  return tokens >= cache.minimum ? tokens : 0;
}

// Reject incompatible current billing assumptions rather than silently dropping discounts.
export const rowSchema = rowFields.superRefine((row, ctx) => {
  const error = (field: keyof Row, message: string) =>
    ctx.addIssue({ code: "custom", path: [field], message });

  const current = resolveModel(row.provider, row.model);
  if (!current) {
    return error("model", "Select a supported model from this provider.");
  }

  const limit = capacity(row, current);
  if (limit) {
    error(row.outputTokens > current.maxOutput ? "outputTokens" : "inputTokens", limit);
  }

  // Reject impossible baseline discounts before comparing alternatives.
  if (row.currentBatch > row.delay) {
    error("currentBatch", "Include existing batches in the delay-tolerant share.");
  }
  if (row.currentBatch && !current.batch) {
    error("currentBatch", "No verified discounted batch rate for this model.");
  }

  if (row.currentCache && !prefixTokens(row, current)) {
    error(
      "currentCache",
      current.cache
        ? "Increase the repeated prefix to at least " + current.cache.minimum + " tokens."
        : "Cannot verify cached pricing for this model.",
    );
  }
  if (row.currentCache && row.currentBatch === 100 && !current.cache?.batchCompatible) {
    error("currentCache", "This model has no verified batch cache rate.");
  }
});

export const reportSchema = z.array(rowSchema).min(1).max(30);

// Explicit scenario defaults keep unconfirmed routing and speculative warm hits out of totals.
export const defaults: Row = {
  name: "New workload",
  provider: "OpenAI",
  model: "gpt-5.4-mini-2026-03-17",
  task: "Chat",
  preference: "Good enough is fine",
  strategy: strategies[0],
  application: applications[0],
  trafficPattern: "steady",
  monthlyRequests: 100000,
  inputTokens: 1200,
  outputTokens: 300,
  prefix: 0,
  delay: 0,
  currentBatch: 0,
  currentCache: false,
  discount: 0,
  onlineHit: 0,
  batchHit: 0,
  offPeak: 0,
  allowSwitch: true,
  easy: 30,
  confirmed: false,
};

// Separate latency requirements so the tagging job can move to batch without delaying support.
export const sample: readonly Row[] = [
  {
    ...defaults,
    name: "Live support assistant",
    provider: "Anthropic",
    model: "claude-sonnet-5-5",
    inputTokens: 2400,
    outputTokens: 400,
    prefix: 60,
    onlineHit: 70,
    allowSwitch: false,
  },
  {
    ...defaults,
    name: "Overnight ticket tagging",
    task: "Classification / extraction",
    monthlyRequests: 500000,
    inputTokens: 800,
    outputTokens: 40,
    delay: 100,
  },
];
