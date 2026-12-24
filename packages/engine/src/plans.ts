// Ranks eligible allocations and explains exactly how each technical change affects the bill.

import { destination, portion, USD } from "./billing.ts";
import { capabilityCheck } from "./capability.ts";
import {
  effectiveCatalog,
  models,
  catalogVersion,
  resolveModel,
  utcDateString,
  type Model,
} from "./catalog.ts";
import { evidence, preferences, quality, qualityVersion, tiers } from "./quality.ts";
import { capacity, type Row } from "./workloads.ts";

// Only technical changes participate in the waterfall. Commitment is always a separate scenario.
export const levers = ["Switching", "Routing", "Batching", "Caching"] as const;

type Allocation = "keep" | "switch" | "route";
type Destination = ReturnType<typeof destination>;
type Proof = ReturnType<typeof checkEligibility>["proof"];

export const catalog = { models, quality, catalogVersion, qualityVersion };
export type Catalog = typeof catalog;

/**
 * Reconcile one eligible allocation against the original workload bill.
 * A full switch and a partial route are mutually exclusive. Charging just the
 * difference between consecutive stages makes all contributions sum to the
 * final saving, even if a stage loses a discount and contributes a negative value.
 */
function buildPlan(kind: Allocation, baselineCost: bigint, proof: Proof, parts: Destination[]) {
  const allocated = parts.reduce((sum, part) => sum + part.start.total, 0n);
  const batched = parts.reduce((sum, part) => sum + part.best.beforeCache, 0n);
  const total = parts.reduce((sum, part) => sum + part.best.total, 0n);

  // Only parts without negotiated pricing qualify for the separate commitment offer.
  const eligible = parts.reduce((sum, { best }) => (best.discount ? sum : sum + best.total), 0n);

  const contributions = {
    Switching: kind === "switch" ? baselineCost - allocated : 0n,
    Routing: kind === "route" ? baselineCost - allocated : 0n,
    Batching: allocated - batched,
    Caching: batched - total,
  };

  // Count operational changes only as a tie-breaker after pricing.
  let changes = Number(kind !== "keep");
  for (const { start, best } of parts) {
    changes += Number(start.batches !== best.batches);
    changes += Number(best.beforeCache !== best.total);
  }

  // Model-switch variance (±15% tokens/verbosity) gives an honest range on migrations.
  const saving = baselineCost - total;
  let savingRange = { low: saving, mid: saving, high: saving };
  if (kind === "switch") {
    const lowTotal = (total * 85n) / 100n;
    const highTotal = (total * 115n) / 100n;
    savingRange = { low: baselineCost - highTotal, mid: saving, high: baselineCost - lowTotal };
  } else if (kind === "route" && parts.length === 2) {
    const retained = parts[0]!.best.total;
    const routed = parts[1]!.best.total;
    const lowTotal = retained + (routed * 85n) / 100n;
    const highTotal = retained + (routed * 115n) / 100n;
    savingRange = { low: baselineCost - highTotal, mid: saving, high: baselineCost - lowTotal };
  }

  // Routes list the original destination first and the smaller model last.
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
    saving,
    savingRange,
  };
}

export type Plan = ReturnType<typeof buildPlan>;

// Prefer keeping the current model on ties, then fewer changes, then a single destination.
function comparePlans(left: Plan, right: Plan) {
  if (left.total !== right.total) {
    return left.total < right.total ? -1 : 1;
  }

  const migration = Number(left.kind !== "keep") - Number(right.kind !== "keep");
  return migration || left.changes - right.changes || left.parts.length - right.parts.length;
}

// Give every excluded host an actionable explanation, including the current model.
function checkEligibility(row: Row, current: Model, model: Model, data: Catalog) {
  const comparison = capabilityCheck(row.task, row.strategy, row.application, current, model);
  const proof = {
    ...evidence(model.id, row.task, data.quality),
    assessment: comparison.assessment,
  };
  // Preference indexes start at zero. Tier zero is reserved for unverified evidence.
  const floor = preferences.indexOf(row.preference) + 1;
  let reason = capacity(row, model);
  if (reason === null && proof.level < floor) {
    reason = tiers[proof.level] + " for this task, requires " + tiers[floor] + ".";
  }

  // A comparable score cannot override a hard task floor, token limit or a
  // weaker task rating in preservation mode.
  if (
    !reason &&
    row.strategy === "Preserve current capability" &&
    proof.level < evidence(current.id, row.task, data.quality).level
  ) {
    reason = "Lower task tier than the current model.";
  }
  return { model, proof, reason: reason ?? comparison.reason };
}

// Several providers can host the same family. Show its cheapest eligible full-workload plan once.
function distinctAlternatives(alternatives: Plan[]) {
  const families = new Set<string>();
  return alternatives.sort(comparePlans).filter(({ target }) => {
    const family = target.model.family;
    if (families.has(family)) {
      return false;
    }
    families.add(family);
    return true;
  });
}

export type DisplayOption = {
  model: Model;
  proof: Proof;
  allocated: bigint | null;
  batched: bigint | null;
  total: bigint | null;
  requests: number;
  batches: number;
  hits: number;
  savingRange: { low: bigint; mid: bigint; high: bigint } | null;
  kind: Allocation;
  eligible: boolean;
  reason: string | null;
};

function toDisplayOption(
  plan: Plan | null,
  model: Model,
  proof: Proof,
  requests: number,
  eligible: boolean,
  reason: string | null,
): DisplayOption {
  if (!plan) {
    return {
      model,
      proof,
      allocated: null,
      batched: null,
      total: null,
      requests,
      batches: 0,
      hits: 0,
      savingRange: null,
      kind: "switch",
      eligible,
      reason,
    };
  }
  const hits = plan.target.groups.reduce((sum, group) => sum + group.hits, 0);
  return {
    model: plan.target.model,
    proof: plan.proof,
    allocated: plan.allocated,
    batched: plan.batched,
    total: plan.total,
    requests: plan.target.requests,
    batches: plan.target.batches,
    hits,
    savingRange: plan.savingRange,
    kind: plan.kind,
    eligible,
    reason,
  };
}

/** Evaluate one validated workload. Always show its real baseline, even if
 * the original model no longer meets the requested task quality floor.
 */
function analyzeWorkload(row: Row, data: Catalog, activeModels: readonly Model[]) {
  const current = resolveModel(row.provider, row.model, activeModels);

  if (!current) {
    throw new Error("Cannot price the selected model.");
  }

  const baseline = destination(row, current, row.monthlyRequests, true);
  const baselineCost = baseline.start.total;
  const checks = activeModels.map((model) => checkEligibility(row, current, model, data));
  const original = checks.find((check) => check.model.id === current.id)!;

  const plans: Plan[] = [];
  const pilots: Plan[] = [];
  const alternatives: Plan[] = [];
  const easyRequests = portion(row.monthlyRequests, row.easy);

  // A partial route must leave a qualifying original model serving the remaining work.
  const canRoute = !original.reason && easyRequests > 0 && easyRequests < row.monthlyRequests;
  const routingPlans = row.confirmed ? plans : pilots;

  for (const { model, proof, reason } of checks) {
    if (reason) {
      continue;
    }

    const isCurrent = model.id === current.id;
    const fullAllocation = isCurrent
      ? baseline
      : destination(row, model, row.monthlyRequests, false);
    const fullPlan = buildPlan(isCurrent ? "keep" : "switch", baselineCost, proof, [
      fullAllocation,
    ]);

    // Comparable prices stay visible even when the user disallows a full switch.
    alternatives.push(fullPlan);
    if (isCurrent || row.allowSwitch) {
      plans.push(fullPlan);
    }

    if (canRoute && !isCurrent && model.small && model.family !== current.family) {
      const retained = destination(row, current, row.monthlyRequests - easyRequests, true);
      const routed = destination(row, model, easyRequests, false);
      routingPlans.push(buildPlan("route", baselineCost, proof, [retained, routed]));
    }
  }

  // An unconfirmed routing pilot cannot win or inflate the advertised saving.
  const ranked = distinctAlternatives(alternatives);
  const winner = plans.sort(comparePlans)[0] ?? null;
  // A pilot shows what routing could save beyond the best same-model / current winning bill.
  const candidate = pilots.sort(comparePlans)[0];
  const referenceTotal = winner ? winner.total : baseline.best.total;
  const pilot = candidate && candidate.total < referenceTotal ? candidate : null;
  const pilotSaving = pilot ? referenceTotal - pilot.total : 0n;

  // Always present up to 3 distinct-family options per line, while keeping all remaining
  // eligible and rejected families in `allOptions` for expandable details and modal charts.
  const eligibleOptions: DisplayOption[] = ranked.map((plan) =>
    toDisplayOption(plan, plan.target.model, plan.proof, row.monthlyRequests, true, null),
  );
  const seen = new Set(eligibleOptions.map((item) => item.model.family));
  const rejectedFill: DisplayOption[] = [];
  for (const check of checks) {
    if (!check.reason || seen.has(check.model.family)) {
      continue;
    }
    seen.add(check.model.family);
    const overLimit = capacity(row, check.model) !== null;
    const preview = overLimit
      ? null
      : buildPlan("switch", baselineCost, check.proof, [
          destination(row, check.model, row.monthlyRequests, false),
        ]);
    rejectedFill.push(
      toDisplayOption(preview, check.model, check.proof, row.monthlyRequests, false, check.reason),
    );
  }
  rejectedFill.sort((a, b) => {
    if (a.total === null && b.total === null) {
      return 0;
    }
    if (a.total === null) {
      return 1;
    }
    if (b.total === null) {
      return -1;
    }
    return a.total < b.total ? -1 : a.total > b.total ? 1 : 0;
  });
  const allOptions = [...eligibleOptions, ...rejectedFill];
  const options = allOptions.slice(0, 3);

  return {
    row,
    original,
    baseline: baseline.start,
    winner,
    plans,
    pilot,
    pilotSaving,
    alternatives: ranked,
    options,
    allOptions,
    checks,
    reason: explainRecommendation(winner, original.reason, row, baseline.start.batches, pilot),
  };
}

export type Analysis = ReturnType<typeof analyzeWorkload>;

// Generate factual explanations without an AI call, including higher costs and no eligible plan.
function explainRecommendation(
  winner: Plan | null,
  mismatch: string | null,
  row: Row,
  currentBatches: number,
  pilot: Plan | null,
) {
  if (!winner) {
    return row.allowSwitch
      ? "No plan meets the task floor, capability, application and token requirements."
      : "The current model cannot qualify. Allow a full switch or revise the quality floor.";
  }
  if (winner.saving < 0n) {
    return "Meeting the selected quality floor increases the monthly bill.";
  }
  if (mismatch) {
    return "The current model is below the quality floor. This is the least expensive qualifying plan.";
  }
  if (!winner.saving) {
    const constraints = [
      row.allowSwitch
        ? "No cheaper plan qualifies under these settings."
        : "Full switching is off. Batching and caching provide no further savings.",
    ];
    if (pilot) {
      constraints.push("Review the routing pilot and confirm the easy share to include it.");
    } else if (!row.easy || row.easy === 100 || !portion(row.monthlyRequests, row.easy)) {
      constraints.push("A partial route needs at least one easy request and one retained request.");
    } else {
      constraints.push(
        "No cheaper partial route qualifies under the current quality and application limits.",
      );
    }
    return constraints.join(" ");
  }
  if (winner.kind === "route") {
    return "Routing the confirmed easy requests lowers cost while retaining the original model for the rest.";
  }
  if (winner.kind === "switch") {
    return "This replacement has the lowest complete bill after processing and cache costs.";
  }

  // The sign of the request delta determines which direction the recommendation describes.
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

// Apply strict thresholds before display rounding. Exactly $50 and $1,000 use report sharing.
export function nextAction(saving: bigint): "increase" | "call" | "alerts" | "report" {
  if (saving < 0n) {
    return "increase";
  }
  if (saving > 1000n * USD) {
    return "call";
  }
  if (saving < 50n * USD) {
    return "alerts";
  }
  return "report";
}

/**
 * Entry point for both the local preview and the server's permanent report.
 * Inputs have already passed reportSchema. An incomplete set of winners returns
 * a null summary so an unpriceable workload never disappears from the total.
 */
export function optimize(
  rows: readonly Row[],
  data: Catalog = catalog,
  asOfDate = utcDateString(),
) {
  const activeModels = effectiveCatalog(data.models, asOfDate);
  const analyses = rows.map((row) => analyzeWorkload(row, data, activeModels));
  const current = analyses.reduce((sum, analysis) => sum + analysis.baseline.total, 0n);
  const meta = {
    engineVersion: "2.3.0",
    pricingVersion: data.catalogVersion,
    qualityVersion: data.qualityVersion,
    effectiveDate: asOfDate,
    currency: "USD",
    unitsPerDollar: USD,
    analyses,
    current,
  };

  const winners = analyses.flatMap(({ winner }) => (winner ? [winner] : []));
  if (!rows.length || winners.length !== rows.length) {
    return { ...meta, summary: null };
  }

  const optimized = winners.reduce((sum, winner) => sum + winner.total, 0n);
  const saving = current - optimized;
  const savingRange = {
    low: winners.reduce((sum, winner) => sum + winner.savingRange.low, 0n),
    mid: saving,
    high: winners.reduce((sum, winner) => sum + winner.savingRange.high, 0n),
  };
  const potentialRoutingSaving = analyses.reduce((sum, a) => sum + a.pilotSaving, 0n);

  // Apply 20% once to the pooled eligible spend. It never enters the four technical
  // contributions, the annual saving or the threshold for contacting Meterline.
  const eligibleSpend = winners.reduce((sum, winner) => sum + winner.eligible, 0n);
  const commitment = eligibleSpend / 5n;

  const contributions = levers.map((lever) => ({
    lever,
    value: winners.reduce((sum, winner) => sum + winner.contributions[lever], 0n),
  }));

  return {
    ...meta,
    summary: {
      optimized,
      saving,
      savingRange,
      potentialRoutingSaving,
      annual: saving * 12n,
      contributions,
      commitment,
      committed: optimized - commitment,
      action: nextAction(saving),
    },
  };
}

export type Report = ReturnType<typeof optimize>;
