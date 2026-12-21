// Implements the original single-model estimate for Express and legacy engine consumers.

import { z } from "zod";
import { price } from "./pricing.ts";
import { integerInRange, maximumMonthlyRequests } from "./validation.ts";

// Keep v1 wording stable for clients that display validation errors verbatim.
const legacyInteger = (minimum: number, maximum: number) =>
  integerInRange(minimum, maximum, "legacy");

// Preserve the first single-model API contract and context check.
export const workloadSchema = z
  .strictObject({
    provider: z.literal(price.provider),
    model: z.literal(price.model),
    monthlyRequests: legacyInteger(0, maximumMonthlyRequests),
    inputTokens: legacyInteger(1, price.contextWindow),
    outputTokens: legacyInteger(0, price.maxOutputTokens),
  })
  .refine((row) => row.inputTokens + row.outputTokens <= price.contextWindow, {
    path: ["inputTokens"],
    message: "Input and output together must fit within 400,000 tokens.",
  });

export type Workload = Readonly<z.infer<typeof workloadSchema>>;

// A thousandth of a dollar per million tokens equals a nanodollar per token.
// Keep this original /estimate scale separate from the finer multi-model arithmetic.
function priceTokenVolume(requests: number, tokensPerRequest: number, milliUsdPerMillion: number) {
  const tokens = requests * tokensPerRequest;
  return { tokens, nanoUsd: BigInt(tokens) * BigInt(milliUsdPerMillion) };
}

/**
 * Bill a validated single-model workload at list price. The HTTP layer stringifies
 * the bigint totals, so even the largest supported volume survives a JSON round trip.
 */
export function estimateMonthlyCost(row: Workload, rates: typeof price) {
  const input = priceTokenVolume(row.monthlyRequests, row.inputTokens, rates.inputMilliUsd);
  const output = priceTokenVolume(row.monthlyRequests, row.outputTokens, rates.outputMilliUsd);
  return {
    engineVersion: "1.0.0",
    pricingVersion: rates.version,
    currency: rates.currency,
    input,
    output,
    totalNanoUsd: input.nanoUsd + output.nanoUsd,
  };
}
