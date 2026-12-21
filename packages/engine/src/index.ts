import { z } from "zod";
import { price } from "./pricing.ts";

export { price };

// Cap the monthly volume so even a full context per request is a safe integer.
const count = (min: number, max: number) =>
  z
    .int("Enter a whole number.")
    .min(min, "Enter at least " + min + ".")
    .max(max, "Enter at most " + max.toLocaleString("en-US") + ".");

// Preserve the first single-model API contract and context check.
export const workloadSchema = z
  .strictObject({
    provider: z.literal(price.provider),
    model: z.literal(price.model),
    monthlyRequests: count(0, 1_000_000_000),
    inputTokens: count(1, price.contextWindow),
    outputTokens: count(0, price.maxOutputTokens),
  })
  .refine((row) => row.inputTokens + row.outputTokens <= price.contextWindow, {
    path: ["inputTokens"],
    message: "Input and output together must fit within 400,000 tokens.",
  });

export type Workload = Readonly<z.infer<typeof workloadSchema>>;

// Multiply exact monthly token volume by the integer nanodollar rate.
function charge(requests: number, tokensPerRequest: number, milliUsdPerMillion: number) {
  const tokens = requests * tokensPerRequest;
  return { tokens, nanoUsd: BigInt(tokens) * BigInt(milliUsdPerMillion) };
}

// Keep exact monetary values until the display or JSON boundary.
export function estimateMonthlyCost(row: Workload, rates: typeof price) {
  const input = charge(row.monthlyRequests, row.inputTokens, rates.inputMilliUsd);
  const output = charge(row.monthlyRequests, row.outputTokens, rates.outputMilliUsd);
  return {
    engineVersion: "1.0.0",
    pricingVersion: rates.version,
    currency: rates.currency,
    input,
    output,
    totalNanoUsd: input.nanoUsd + output.nanoUsd,
  };
}

// Public entry points share the same typed rules across the browser and Express.
export * from "./catalog.ts";
export * from "./quality.ts";
export * from "./workloads.ts";
export * from "./plans.ts";
export { USD, type Group } from "./billing.ts";

// Export the draft contract separately from confirmed billable rows.
export * from "./intake.ts";

// Public reporting and private lead contracts share validation across both apps.
export * from "./reports.ts";
