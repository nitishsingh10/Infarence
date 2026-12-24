// Convert one reviewed activity (a coding session, chat or document) into ordinary
// billable requests. Profiles and free text stay outside the cost engine.

import { z } from "zod";
import { destination } from "./billing.ts";
import { resolveModel } from "./catalog.ts";
import { defaults, rowFields, rowSchema, type Row } from "./workloads.ts";
import { integerInRange, maximumMonthlyRequests } from "./validation.ts";

const assumptions = z.strictObject({
  provider: rowFields.shape.provider,
  model: rowFields.shape.model,
  task: rowFields.shape.task,
  unitsPerMonth: integerInRange(1, maximumMonthlyRequests),
  callsPerUnit: integerInRange(1, 100_000),
  // Without a basis, existing callers supply a total per activity.
  tokenBasis: z.enum(["unit", "call", "month"]).optional(),
  tokensPerUnit: integerInRange(1, 100_000_000),
  inputPercent: integerInRange(1, 100),
});

export type GuidedUsage = z.infer<typeof assumptions>;

/**
 * Spread the input and output independently over a unit's API calls. The first
 * remainder calls get one extra token, so even a 62,000-token session divided
 * across 18 calls keeps its exact total. Each remainder creates at most one
 * boundary, leaving at most three distinct request sizes regardless of volume.
 */
function groupCalls(usage: GuidedUsage, tokens: number) {
  const { task, provider, model } = usage;
  // Partition the entire stated token budget once, then repeat that group.
  // Dividing a monthly budget by sessions first would discard the remainder.
  const monthlyCalls = usage.callsPerUnit * usage.unitsPerMonth;
  let calls = usage.callsPerUnit;
  if (usage.tokenBasis === "month") {
    calls = monthlyCalls;
  } else if (usage.tokenBasis === "call") {
    calls = 1;
  }
  const repetitions = monthlyCalls / calls;
  const input = Math.round((tokens * usage.inputPercent) / 100);
  const output = tokens - input;
  const boundaries = [...new Set([0, input % calls, output % calls, calls])].sort(
    (left, right) => left - right,
  );

  return boundaries.slice(1).map((end, index): Row => {
    const start = boundaries[index]!;
    const suffix = boundaries.length > 2 ? " " + (index + 1) : "";
    return {
      ...defaults,
      provider,
      model,
      task,
      name: "Guided · " + task + suffix,
      monthlyRequests: (end - start) * repetitions,
      inputTokens: Math.floor(input / calls) + Number(start < input % calls),
      outputTokens: Math.floor(output / calls) + Number(start < output % calls),
    };
  });
}

// Validate even the outer scenarios before pricing. A long session can span many
// requests, but each individual request still has to fit the selected model.
export const guidedSchema = assumptions.superRefine((usage, ctx) => {
  if (!resolveModel(usage.provider, usage.model)) {
    ctx.addIssue({ code: "custom", path: ["model"], message: "Choose a model to price." });
    return;
  }
  if (usage.unitsPerMonth * usage.callsPerUnit > maximumMonthlyRequests) {
    ctx.addIssue({
      code: "custom",
      path: ["unitsPerMonth"],
      message: "Use at most one billion API calls per month.",
    });
    return;
  }
  for (const scenario of scenarios(usage)) {
    for (const row of scenario.rows) {
      const checked = rowSchema.safeParse(row);
      if (!checked.success) {
        const reason =
          row.inputTokens === 0
            ? "Each call needs at least one input token."
            : checked.error.issues[0]!.message;
        ctx.addIssue({
          code: "custom",
          path: ["tokensPerUnit"],
          message:
            scenario.label + " scenario. " + reason + " Adjust the token count, split or calls.",
        });
        return;
      }
    }
  }
});

// Vary only the amount of text. These are sensitivity checks, not statistical bounds.
function scenarios(usage: GuidedUsage) {
  return [
    { label: "Low", tokens: Math.round(usage.tokensPerUnit / 2) },
    { label: "Middle", tokens: usage.tokensPerUnit },
    { label: "High", tokens: usage.tokensPerUnit * 2 },
  ].map(({ label, tokens }) => ({ label, tokens, rows: groupCalls(usage, tokens) }));
}

/** Only call after review. Reuse online list billing, including per-call context bands.
 * Multiply the exact bill first, so sub-cent activities survive monthly aggregation. */
export function estimateGuided(confirmed: GuidedUsage) {
  const usage = guidedSchema.parse(confirmed);
  const model = resolveModel(usage.provider, usage.model)!;
  return scenarios(usage).map((scenario) => {
    const monthly = scenario.rows.reduce(
      (total, row) => total + destination(row, model, row.monthlyRequests, true).start.total,
      0n,
    );
    return { ...scenario, monthly, perUnit: monthly / BigInt(usage.unitsPerMonth) };
  });
}
