import { z } from "zod";
import { levers, optimize, type Report } from "./plans.ts";
import { reportSchema, rowFields, type Row } from "./workloads.ts";
import { tiers } from "./quality.ts";
import { checkedOn } from "./catalog.ts";

// Only these confirmed fields may leave the editor. Never store free-form workload names.
const inputs = z.object(
  rowFields.pick({
    provider: true,
    model: true,
    task: true,
    preference: true,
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
  .refine((v) => v.delivery || v.followUp || v.alerts, "Choose at least one request.");
export type Contact = z.infer<typeof contactSchema>;

// Persist exact amounts as decimal strings. Validate historical snapshots without looking up
// the current catalog, so retired model IDs and old recommendations remain readable.
const amount = z.union([
  z.bigint(),
  z
    .string()
    .regex(/^-?\d{1,40}$/)
    .transform((s) => BigInt(s)),
]);
const model = z.object({ provider: z.string(), name: z.string(), id: z.string() });
const bill = z.object({
  model,
  total: amount,
  requests: z.int(),
  batches: z.int(),
  hits: z.int(),
  rates: z.url(),
});
const option = z.object({
  model,
  total: amount,
  tier: z.string(),
  basis: z.string(),
  judgment: z.string(),
  source: z.url().optional(),
  batches: z.int(),
});
const analysis = z.object({
  inputs,
  baseline: bill,
  reason: z.string(),
  winner: z
    .object({
      kind: z.enum(["keep", "switch", "route"]),
      allocated: amount,
      batched: amount,
      total: amount,
      saving: amount,
      parts: z.array(bill),
    })
    .nullable(),
  alternatives: z.array(option).max(3),
  eligible: z.int(),
  excluded: z.array(z.object({ model, reason: z.string() })),
});

// This projection is also applied on public reads. Extra keys, including nested database
// metadata, are stripped at every level. Workload names are generated only for editing.
export const snapshotSchema = z.object({
  format: z.literal(1),
  engineVersion: z.string(),
  pricingVersion: z.string(),
  qualityVersion: z.string(),
  checkedOn: z.string(),
  currency: z.literal("USD"),
  unitsPerDollar: amount,
  current: amount,
  analyses: z.array(analysis).min(1).max(30),
  summary: z
    .object({
      optimized: amount,
      saving: amount,
      annual: amount,
      commitment: amount,
      committed: amount,
      contributions: z.array(z.object({ lever: z.enum(levers), value: amount })),
      action: z.enum(["call", "alerts", "report", "increase"]),
    })
    .nullable(),
});
export type Snapshot = z.infer<typeof snapshotSchema>;

// Include the actual winning allocation and evidence, without every internal competing plan.
function charges(b: Report["analyses"][number]["baseline"]) {
  return {
    model: b.model,
    total: b.total,
    requests: b.requests,
    batches: b.batches,
    hits: b.groups.reduce((sum, group) => sum + group.hits, 0),
    rates: b.model.sources[0],
  };
}

export function snapshot(rows: readonly Row[]): Snapshot {
  const report = optimize(publicRows(reportSchema.parse(rows)));
  return snapshotSchema.parse({
    format: 1,
    checkedOn,
    engineVersion: report.engineVersion,
    pricingVersion: report.pricingVersion,
    qualityVersion: report.qualityVersion,
    currency: report.currency,
    unitsPerDollar: report.unitsPerDollar,
    current: report.current,
    summary: report.summary,
    analyses: report.analyses.map((a) => {
      const w = a.winner;
      return {
        inputs: a.row,
        baseline: charges(a.baseline),
        reason: a.reason,
        winner: w && {
          kind: w.kind,
          allocated: w.allocated,
          batched: w.batched,
          total: w.total,
          saving: w.saving,
          parts: w.parts.map((p) => charges(p.best)),
        },
        eligible: a.alternatives.length,
        alternatives: a.alternatives.slice(0, 3).map((p) => ({
          model: p.target.model,
          total: p.total,
          tier: tiers[p.proof.level],
          basis: p.proof.basis,
          judgment: p.proof.judgment,
          source: p.proof.source,
          batches: p.target.batches,
        })),
        excluded: a.checks
          .filter((c) => c.reason)
          .map((c) => ({ model: c.model, reason: c.reason })),
      };
    }),
  });
}

// PostgreSQL JSONB and network JSON cannot represent JavaScript bigint directly.
export function serializeSnapshot(data: Snapshot) {
  return JSON.stringify(snapshotSchema.parse(data), (_, value) =>
    typeof value === "bigint" ? value.toString() : value,
  );
}
