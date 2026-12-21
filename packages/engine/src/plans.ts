import { destination, portion, USD } from "./billing.ts";
import { models, catalogVersion, resolveModel, type Model } from "./catalog.ts";
import { evidence, preferences, quality, qualityVersion, tiers } from "./quality.ts";
import { capacity, type Row } from "./workloads.ts";

// Only technical changes participate in the waterfall. Commitment is always a separate scenario.
export const levers = ["Switching", "Routing", "Batching", "Caching"] as const;
type Allocation = "keep" | "switch" | "route";
type Destination = ReturnType<typeof destination>;
type Proof = ReturnType<typeof evidence>;
export const catalog = { models, quality, catalogVersion, qualityVersion };
export type Catalog = typeof catalog;

// Use consecutive bills, retaining a negative contribution when a change loses discounts.
function plan(kind: Allocation, base: bigint, proof: Proof, parts: Destination[]) {
  const allocated = parts.reduce((s, p) => s + p.start.total, 0n);
  const batched = parts.reduce((s, p) => s + p.best.beforeCache, 0n);
  const total = parts.reduce((s, p) => s + p.best.total, 0n);
  const eligible = parts.reduce((s, p) => s + (p.best.discount ? 0n : p.best.total), 0n);
  const contributions = {
    Switching: kind === "switch" ? base - allocated : 0n,
    Routing: kind === "route" ? base - allocated : 0n,
    Batching: allocated - batched,
    Caching: batched - total,
  };
  // Count changes only as a tie-breaker. Cost always takes priority.
  const changes = parts.reduce(
    (n, p) =>
      n + Number(p.start.batches !== p.best.batches) + Number(p.best.beforeCache !== p.best.total),
    Number(kind !== "keep"),
  );
  const target = parts[parts.length - 1]!.best;
  return {
    kind,
    parts,
    proof,
    allocated,
    batched,
    total,
    eligible,
    contributions,
    changes,
    target,
    saving: base - total,
  };
}

export type Plan = ReturnType<typeof plan>;

// Prefer keeping the current model on ties, then fewer changes, then a single destination.
function compare(a: Plan, b: Plan) {
  if (a.total !== b.total) {
    return a.total < b.total ? -1 : 1;
  }
  return (
    Number(a.kind !== "keep") - Number(b.kind !== "keep") ||
    a.changes - b.changes ||
    a.parts.length - b.parts.length
  );
}

// Give every excluded host an actionable explanation, including the current model.
function evaluate(row: Row, model: Model, data: Catalog) {
  const proof = evidence(model.id, row.task, data.quality);
  const floor = preferences.indexOf(row.preference) + 1;
  const reason =
    capacity(row, model) ??
    (proof.level < floor
      ? tiers[proof.level] + " for this task, requires " + tiers[floor] + "."
      : null);
  return { model, proof, reason };
}

// Compare replacements independently from the routing pilot. All destinations must qualify.
function analyze(row: Row, data: Catalog) {
  const current = resolveModel(row.provider, row.model, data.models);

  if (!current) {
    throw new Error("Cannot price the selected model.");
  }

  const baseline = destination(row, current, row.monthlyRequests, true);
  const base = baseline.start.total;
  const checks = data.models.map((model) => evaluate(row, model, data));
  const original = checks.find((check) => check.model.id === current.id)!;
  const plans: Plan[] = [];
  const pilots: Plan[] = [];
  const alternatives: Plan[] = [];
  const easy = portion(row.monthlyRequests, row.easy);

  // The current price remains visible even when its task assessment disqualifies it.
  for (const { model, proof, reason } of checks) {
    if (reason) {
      continue;
    }
    const same = model.id === current.id;
    const full = plan(same ? "keep" : "switch", base, proof, [
      same ? baseline : destination(row, model, row.monthlyRequests, false),
    ]);
    // Retain all eligible prices for comparison, even when migration is disabled.
    alternatives.push(full);
    if (same || row.allowSwitch) {
      plans.push(full);
    }

    // Retain at least one request on the original model. A 100% move is a switch.
    if (
      !same &&
      !original.reason &&
      model.small &&
      model.family !== current.family &&
      easy > 0 &&
      easy < row.monthlyRequests
    ) {
      const route = plan("route", base, proof, [
        destination(row, current, row.monthlyRequests - easy, true),
        destination(row, model, easy, false),
      ]);
      (row.confirmed ? plans : pilots).push(route);
    }
  }

  // Rank distinct full-workload destinations for a fair comparison, even in cautious mode.
  const families = new Set<string>();
  const ranked = alternatives.sort(compare).filter((option) => {
    const family = option.target.model.family;
    if (families.has(family)) {
      return false;
    }
    families.add(family);
    return true;
  });
  // Never let an unconfirmed scenario replace a real plan.
  const winner = plans.sort(compare)[0] ?? null;
  const pilot = pilots.sort(compare)[0] ?? null;
  return {
    row,
    original,
    baseline: baseline.start,
    winner,
    plans,
    pilot,
    alternatives: ranked,
    checks,
    reason: explain(winner, original.reason, row.allowSwitch, baseline.start.batches),
  };
}

export type Analysis = ReturnType<typeof analyze>;

// Generate factual explanations without an AI call, including higher costs and no eligible plan.
function explain(
  winner: Plan | null,
  mismatch: string | null,
  allow: boolean,
  currentBatches: number,
) {
  if (!winner) {
    return allow
      ? "No model meets both the quality and token limits."
      : "The current model cannot qualify. Allow a full switch or revise the quality floor.";
  }
  if (winner.saving < 0n) {
    return "Meeting the selected quality floor increases the monthly bill.";
  }
  if (mismatch) {
    return "The current model is below the quality floor. This is the least expensive qualifying plan.";
  }
  if (!winner.saving) {
    return "The current setup is already the lowest-cost eligible option.";
  }
  if (winner.kind === "route") {
    return "Routing the confirmed easy requests lowers cost while retaining the original model for the rest.";
  }
  if (winner.kind === "switch") {
    return "This replacement has the lowest complete bill after processing and cache costs.";
  }

  // A lower bill can result from a move in either direction. Count requests, not dollars.
  const delta = winner.target.batches - currentBatches;
  if (delta === 0) {
    return "The lowest cost comes from adjusting prefix reuse on the current model.";
  }
  const count =
    Math.abs(delta).toLocaleString("en-US") + (Math.abs(delta) === 1 ? " request" : " requests");
  if (delta > 0) {
    return "Move " + count + " from online to batch to lower the bill on the current model.";
  }

  // Mention reuse only if the winning online group actually receives cached reads.
  const reuse = winner.target.groups.some((group) => !group.batch && group.reads > 0);
  return (
    "Move " +
    count +
    " from batch to online processing " +
    (reuse
      ? "because the online cache savings outweigh the batch discount."
      : "to lower the bill on the current model.")
  );
}

// Compare the exact amount before rounding. The actual lead flows belong to the sharing milestone.
export function nextAction(saving: bigint): "increase" | "call" | "alerts" | "report" {
  return saving < 0n
    ? "increase"
    : saving > 1000n * USD
      ? "call"
      : saving < 50n * USD
        ? "alerts"
        : "report";
}

// Do not let an incomplete row quietly disappear from the optimized bill.
export function optimize(rows: readonly Row[], data: Catalog = catalog) {
  const analyses = rows.map((row) => analyze(row, data));
  const current = analyses.reduce((sum, a) => sum + a.baseline.total, 0n);
  const meta = {
    engineVersion: "2.0.2",
    pricingVersion: data.catalogVersion,
    qualityVersion: data.qualityVersion,
    currency: "USD",
    unitsPerDollar: USD,
    analyses,
    current,
  };
  const winners = analyses.flatMap((a) => (a.winner ? [a.winner] : []));

  if (!rows.length || winners.length !== rows.length) {
    return { ...meta, summary: null };
  }

  // Only winners contribute. Negotiated destinations never receive an extra 20% off.
  const optimized = winners.reduce((sum, w) => sum + w.total, 0n);

  const saving = current - optimized;

  const commitment = winners.reduce((sum, w) => sum + w.eligible, 0n) / 5n;

  const contributions = levers.map((lever) => ({
    lever,
    value: winners.reduce((sum, w) => sum + w.contributions[lever], 0n),
  }));

  return {
    ...meta,
    summary: {
      optimized,
      saving,
      annual: saving * 12n,
      contributions,
      commitment,
      committed: optimized - commitment,
      action: nextAction(saving),
    },
  };
}
export type Report = ReturnType<typeof optimize>;
