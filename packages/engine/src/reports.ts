// Separates public snapshots, private contacts and server-side report creation.

import { z } from "zod";
import { levers, optimize, type Analysis, type DisplayOption } from "./plans.ts";
import { reportSchema, rowFields, type Row } from "./workloads.ts";
import { tiers } from "./quality.ts";
import { checkedOn, utcDateString } from "./catalog.ts";

// Only these confirmed fields may leave the editor. Never store free-form workload names.
const inputs = z.object(
  rowFields.pick({
    provider: true,
    model: true,
    task: true,
    preference: true,
    strategy: true,
    application: true,
    trafficPattern: true,
    monthlyRequests: true,
    inputTokens: true,
    outputTokens: true,
    prefix: true,
    delay: true,
    onlineHit: true,
    batchHit: true,
    currentBatch: true,
    currentCache: true,
    discount: true,
    allowSwitch: true,
    easy: true,
    confirmed: true,
    offPeak: true,
  }).shape,
);

// Replace free text before pricing so it cannot appear in a stored or shared result.
export function publicRows(rows: readonly Row[]) {
  return rows.map((row, index) => ({
    ...inputs.parse(row),
    name: "Workload " + (index + 1),
  }));
}

// Accept only inputs, never client totals. An idempotency key identifies one save attempt.
export const saveSchema = z.strictObject({ requestId: z.uuidv4(), rows: reportSchema });
export const reportId = z.uuidv4();

// Keep contact details in a separate contract. No marketing preference is implicit in delivery.
export const bands = ["Under $1,000", "$1,000–$10,000", "Over $10,000"] as const;
const optionalText = z
  .string()
  .trim()
  .max(100)
  .regex(/^[^\r\n]*$/)
  .optional();
export const contactSchema = z
  .strictObject({
    email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
    company: optionalText,
    role: optionalText,
    band: z.enum(bands).optional(),
    delivery: z.boolean(),
    followUp: z.boolean(),
    alerts: z.boolean(),
  })
  .refine(
    (contact) => contact.delivery || contact.followUp || contact.alerts,
    "Choose at least one request.",
  );

export type Contact = z.infer<typeof contactSchema>;

// Persist exact amounts as decimal strings. Validate historical snapshots without looking up
// the current catalog, so retired model IDs and old recommendations remain readable.
const amount = z.union([
  z.bigint(),
  z
    .string()
    .regex(/^-?\d{1,40}$/)
    .transform((decimal) => BigInt(decimal)),
]);
const model = z.object({ provider: z.string(), name: z.string(), id: z.string() });
const bill = z.object({
  model,
  tier: z.string().optional(),
  total: amount,
  requests: z.int(),
  batches: z.int(),
  hits: z.int(),
  rates: z.url(),
});
// Freeze both evidence and app checks. Old format-1 snapshots have neither and
// must never acquire current evidence on a later read.
const assessment = z
  .object({
    confidence: z.enum(["Same model", "Tested", "Untested"]).optional(),
    comparison: z.string(),
    benchmarkSource: z.url().optional(),
    support: z.string(),
    applicationSource: z.url().optional(),
    checkedOn: z.string(),
  })
  .optional();

const option = z.object({
  assessment,
  model,
  allocated: amount.nullable().optional(),
  batched: amount.nullable().optional(),
  total: amount.nullable(),
  requests: z.int().optional(),
  tier: z.string(),
  basis: z.string(),
  judgment: z.string(),
  source: z.url().optional(),
  batches: z.int(),
  hits: z.int().optional(),
  savingRange: z.object({ low: amount, mid: amount, high: amount }).nullable().optional(),
  eligible: z.boolean().optional(),
  rejectionReason: z.string().nullable().optional(),
});
const analysis = z.object({
  // Apply defaults only when editing a copy. Historical API responses must not
  // claim a visitor chose a strategy or app before those controls existed.
  inputs: inputs.extend({
    strategy: rowFields.shape.strategy.removeDefault().optional(),
    application: rowFields.shape.application.removeDefault().optional(),
    trafficPattern: rowFields.shape.trafficPattern.removeDefault().optional(),
  }),
  baseline: bill,
  reason: z.string(),
  winner: z
    .object({
      kind: z.enum(["keep", "switch", "route"]),
      tier: z.string().optional(),
      assessment,
      allocated: amount,
      batched: amount,
      total: amount,
      saving: amount,
      savingRange: z.object({ low: amount, mid: amount, high: amount }).optional(),
      parts: z.array(bill),
    })
    .nullable(),
  alternatives: z.array(option).max(3),
  options: z.array(option).max(3).optional(),
  allOptions: z.array(option).max(25).optional(),
  pilotSaving: amount.optional(),
  eligible: z.int(),
  excluded: z.array(z.object({ model, reason: z.string(), assessment })),
});

// This projection is also applied on public reads. Extra keys, including nested database
// metadata, are stripped at every level. Workload names are generated only for editing.
export const snapshotSchema = z.object({
  format: z.literal(1),
  engineVersion: z.string(),
  pricingVersion: z.string(),
  qualityVersion: z.string(),
  checkedOn: z.string(),
  effectiveDate: z.string().optional(),
  currency: z.literal("USD"),
  unitsPerDollar: amount,
  current: amount,
  analyses: z.array(analysis).min(1).max(30),
  summary: z
    .object({
      optimized: amount,
      saving: amount,
      savingRange: z.object({ low: amount, mid: amount, high: amount }).optional(),
      potentialRoutingSaving: amount.optional(),
      annual: amount,
      commitment: amount,
      committed: amount,
      contributions: z.array(z.object({ lever: z.enum(levers), value: amount })),
      action: z.enum(["call", "alerts", "report", "increase"]),
    })
    .nullable(),
});

export type Snapshot = z.infer<typeof snapshotSchema>;

// Reduce each actual destination to the fields needed for reading an old bill.
function publicBill(bill: Analysis["baseline"]) {
  return {
    model: bill.model,
    total: bill.total,
    requests: bill.requests,
    batches: bill.batches,
    hits: bill.groups.reduce((sum, group) => sum + group.hits, 0),
    rates: bill.model.sources[0],
  };
}

// Keep the evidence used at save time so later quality judgments do not rewrite history.
function publicOption(item: DisplayOption) {
  const { model, proof } = item;
  return {
    model,
    allocated: item.allocated,
    batched: item.batched,
    total: item.total,
    requests: item.requests,
    tier: tiers[proof.level],
    assessment: proof.assessment,
    basis: proof.basis,
    judgment: proof.judgment,
    source: proof.source,
    batches: item.batches,
    hits: item.hits,
    savingRange: item.savingRange,
    eligible: item.eligible,
    rejectionReason: item.reason,
  };
}

function publicAnalysis(analysis: Analysis) {
  const { winner, alternatives, allOptions, checks, pilotSaving } = analysis;
  const fullOptions = allOptions.map(publicOption);
  const top = fullOptions.slice(0, 3);
  return {
    inputs: analysis.row,
    baseline: {
      ...publicBill(analysis.baseline),
      tier: tiers[analysis.original.proof.level],
    },
    reason: analysis.reason,
    winner: winner && {
      kind: winner.kind,
      tier: tiers[winner.proof.level],
      assessment: winner.proof.assessment,
      allocated: winner.allocated,
      batched: winner.batched,
      total: winner.total,
      saving: winner.saving,
      savingRange: winner.savingRange,
      parts: winner.parts.map((part) => publicBill(part.best)),
    },
    eligible: alternatives.length,
    alternatives: top.filter((item) => item.eligible !== false),
    options: top,
    allOptions: fullOptions,
    pilotSaving,
    excluded: checks
      .filter((check) => check.reason)
      .map(({ model, reason, proof }) => ({ model, reason, assessment: proof.assessment })),
  };
}

/**
 * Rebuild a permanent report from confirmed rows. The server never accepts a client's
 * price or winner. Apply the public allowlist last to strip nested internal fields.
 */
export function snapshot(rows: readonly Row[], asOfDate = utcDateString()): Snapshot {
  const confirmed = reportSchema.parse(rows);
  const report = optimize(publicRows(confirmed), undefined, asOfDate);

  return snapshotSchema.parse({
    format: 1,
    checkedOn,
    effectiveDate: report.effectiveDate,
    engineVersion: report.engineVersion,
    pricingVersion: report.pricingVersion,
    qualityVersion: report.qualityVersion,
    currency: report.currency,
    unitsPerDollar: report.unitsPerDollar,
    current: report.current,
    summary: report.summary,
    analyses: report.analyses.map(publicAnalysis),
  });
}

// PostgreSQL JSONB and network JSON cannot represent JavaScript bigint directly.
export function serializeSnapshot(data: Snapshot) {
  return JSON.stringify(snapshotSchema.parse(data), (_, value) =>
    typeof value === "bigint" ? value.toString() : value,
  );
}
