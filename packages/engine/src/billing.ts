// Prices one model allocation. Plan ranking and cross-model decisions belong in plans.ts.

import type { Model } from "./catalog.ts";
import { prefixTokens, type Row } from "./workloads.ts";

// All optimizer amounts use 10^17 units per dollar. One dollar per million tokens is
// 10^11 units per token. Rounding the published rate to six decimals leaves five
// further powers of ten for percentage operations before display rounding.
export const USD = 100_000_000_000_000_000n;

function tokenCost(tokens: number, usdPerMillion: number) {
  const scaledRate = BigInt(Math.round(usdPerMillion * 1_000_000));
  return BigInt(tokens) * scaledRate * 100_000n;
}

// Never round a fractional request up into an eligible batch, pilot or cache hit.
export const portion = (count: number, percent: number) => Math.floor((count * percent) / 100);

// Price a request once per service mode so the search only multiplies counts by integer costs.
function createTariff(row: Row, model: Model, batch: boolean, useCache: boolean) {
  const rates = batch ? model.batch : model.online;

  if (!rates) {
    throw new Error("Missing processing rate");
  }

  // Above the provider threshold the entire request moves into the long-context band.
  const band = model.long && row.inputTokens > model.long.above ? model.long : null;

  const inputFactor = band?.inputFactor ?? 1;
  const outputFactor = band?.outputFactor ?? 1;

  const rule = model.cache;
  const canReuse = useCache && (!batch || rule?.batchCompatible);
  const prefix = canReuse ? prefixTokens(row, model) : 0;
  const hitRate = batch ? row.batchHit : row.onlineHit;

  // Apply the verified batch multiplier once to compatible prefix reads and writes.
  const cacheFactor = batch && rule?.batchCompatible ? rates.input / model.online.input : 1;

  const inputRate = rates.input * inputFactor;
  const outputRate = rates.output * outputFactor;
  const readRate = (rule?.read ?? 0) * cacheFactor * inputFactor;
  const writeRate = (rule?.write ?? 0) * cacheFactor * inputFactor;

  // Start with one write per request. A hit replaces only that write with a cheaper read.
  const prefixWrite = tokenCost(prefix, writeRate);
  const suffixCost = tokenCost(row.inputTokens - prefix, inputRate);
  const outputCost = tokenCost(row.outputTokens, outputRate);
  const costPerMiss = suffixCost + prefixWrite + outputCost;
  const costChangePerHit = tokenCost(prefix, readRate) - prefixWrite;

  // Each active group stores one prefix for a 30-day month. An empty group pays nothing.
  const storage = tokenCost(prefix, rule?.storagePerMillionHour ?? 0) * 720n;
  const offPeakDiscount = model.offPeak ? Math.round((1 - model.offPeak) * 100) : 0;
  const offPeakBasisPoints = BigInt(row.offPeak * offPeakDiscount);

  // A cold group needs initial writes even at 100% reuse. Subsequent expiry and misses
  // are already reflected in the supplied hit rate, so no further penalty applies.
  function quote(requests: number) {
    const warmRequests = Math.max(0, requests - (rule?.coldRequests ?? 1));
    const hits = prefix ? Math.min(portion(requests, hitRate), warmRequests) : 0;

    const processing = costPerMiss * BigInt(requests) + costChangePerHit * BigInt(hits);
    const listCost = processing + (requests ? storage : 0n);
    const offPeakSaving = (listCost * offPeakBasisPoints) / 10_000n;

    return { hits, offPeakSaving, total: listCost - offPeakSaving };
  }

  // Build the auditable token buckets only for splits that need to be shown.
  function detail(requests: number) {
    const bill = quote(requests);
    return {
      ...bill,
      batch,
      requests,
      prefix,
      ordinary: (row.inputTokens - prefix) * requests,
      reads: prefix * bill.hits,
      writes: prefix * (requests - bill.hits),
      output: row.outputTokens * requests,
      inputRate,
      outputRate,
      readRate,
      writeRate,
      storage: requests ? storage : 0n,
    };
  }

  return { quote, detail };
}

export type Group = ReturnType<ReturnType<typeof createTariff>["detail"]>;

// A cached group competes with plain processing independently in each service mode.
function priceServiceMode(row: Row, model: Model, batch: boolean) {
  const plain = createTariff(row, model, batch, false);
  const cached = createTariff(row, model, batch, true);

  // The search needs totals only. Defer token breakdowns until a candidate is selected.
  function minimum(requests: number) {
    const plainCost = plain.quote(requests).total;
    const cachedCost = cached.quote(requests).total;
    return plainCost < cachedCost ? plainCost : cachedCost;
  }

  function group(requests: number, alreadyCached: boolean, optimizeCache: boolean) {
    const plainBill = plain.detail(requests);
    const cachedBill = cached.detail(requests);
    const before = alreadyCached ? cachedBill : plainBill;
    const penalty = cachedBill.total > plainBill.total;

    // Changing settings for a tie would overstate the number of recommended changes.
    let after = before;
    if (optimizeCache && cachedBill.total !== plainBill.total) {
      after = penalty ? plainBill : cachedBill;
    }

    return { before, after, penalty };
  }

  return { minimum, group };
}

/** Prepare the two service modes once for an allocation to a single destination.
 * Both the fast search and the displayed breakdown use the same negotiated discount.
 */
function priceAllocation(row: Row, model: Model, requests: number, original: boolean) {
  const online = priceServiceMode(row, model, false);
  const batch = model.batch && priceServiceMode(row, model, true);
  const alreadyCached = original && row.currentCache;
  const discount = original ? row.discount : 0;
  const payablePercent = BigInt(100 - discount);

  function afterDiscount(subtotal: bigint) {
    return (subtotal * payablePercent) / 100n;
  }

  // Only interior candidates reach this path. The catalog must have a batch price.
  function minimumAt(batches: number) {
    const onlineCost = online.minimum(requests - batches);
    const batchCost = batch!.minimum(batches);
    return afterDiscount(onlineCost + batchCost);
  }

  // The subtotal combines disjoint online and batch groups. Discount once after adding.
  function priceSplit(batches: number, optimizeCache: boolean) {
    const groups = [online.group(requests - batches, alreadyCached, optimizeCache)];
    if (batches) {
      groups.push(batch!.group(batches, alreadyCached, optimizeCache));
    }

    const beforeCache = groups.reduce((sum, group) => sum + group.before.total, 0n);
    const subtotal = groups.reduce((sum, group) => sum + group.after.total, 0n);
    const total = afterDiscount(subtotal);

    return {
      model,
      requests,
      batches,
      discount,
      discountAmount: subtotal - total,
      beforeCache: afterDiscount(beforeCache),
      total,
      groups: groups.map((group) => group.after).filter((group) => group.requests > 0),
      penalty: groups.some((group) => group.penalty),
    };
  }

  return { minimumAt, priceSplit };
}

// Whole percentages repeat after at most 100 requests. Use the smallest shared period
// so common assumptions such as 50% and 0% only need two residue classes.
function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

// For one residue class, floor(count * rate / 100) is linear. Separate the empty group
// (no storage), the cold start and the point at which the percentage becomes the hit cap.
function candidateBatchCounts(
  row: Row,
  model: Model,
  requests: number,
  limit: number,
  endpoints: Set<number>,
) {
  const counts = new Set(endpoints);
  if (limit < 2 || !model.cache || !prefixTokens(row, model)) {
    return counts;
  }

  const online = row.onlineHit;
  const batch = model.cache.batchCompatible ? row.batchHit : 0;
  const period = 100 / gcd(gcd(100, online), batch);
  const cold = model.cache.coldRequests;
  const cuts = new Set([0, limit + 1]);

  // A boundary at group size n maps to batches n for batch and requests - n + 1 for online.
  function addHitBoundaries(rate: number, isBatch: boolean) {
    // Solve count × rate / 100 = count - cold to locate the change in the limiting cap.
    const sizes = [1, cold];
    if (rate > 0 && rate < 100) {
      sizes.push(Math.floor((100 * cold) / (100 - rate)) + 1);
    }
    for (const size of sizes) {
      const cut = isBatch ? size : requests - size + 1;
      if (cut > 0 && cut <= limit) {
        cuts.add(cut);
      }
    }
  }

  addHitBoundaries(online, false);
  addHitBoundaries(batch, true);

  // For example, at 50% reuse, increasing a group by two adds exactly one hit once warm.
  // Within a segment and residue, each cached or plain bill is affine. The cheaper of
  // the two is concave, as is the sum across groups. Its minimum is at an endpoint.
  // The final discount preserves order. Only one period on either side of each cut matters.
  for (const cut of cuts) {
    const end = Math.min(limit + 1, cut + period);
    for (let n = Math.max(0, cut - period); n < end; n++) {
      counts.add(n);
    }
  }
  return counts;
}

/**
 * Price a whole workload or the requests assigned to one side of a route.
 * Compare the actual baseline first, then the same split with optimized caching,
 * all-online, maximum delay and any cheaper intermediate split. Strict comparisons
 * preserve that order on ties without scanning every request in a large workload.
 */
export function destination(row: Row, model: Model, requests: number, original: boolean) {
  const existing = original ? portion(requests, row.currentBatch) : 0;
  const limit = model.batch ? portion(requests, row.delay) : 0;
  const { priceSplit, minimumAt } = priceAllocation(row, model, requests, original);
  const start = priceSplit(existing, false);

  const endpoints = new Set([existing, 0, limit]);
  const options = [...endpoints].map((batches) => priceSplit(batches, true));
  let best = options.reduce(
    (winner, option) => (option.total < winner.total ? option : winner),
    start,
  );

  // Retain breakdowns for the familiar comparison points and at most one additional winner.
  const candidates = candidateBatchCounts(row, model, requests, limit, endpoints);
  let minimum = best.total;
  let winningBatches = best.batches;
  for (const batches of candidates) {
    if (endpoints.has(batches)) {
      continue;
    }

    const total = minimumAt(batches);
    if (total < minimum) {
      winningBatches = batches;
      minimum = total;
    }
  }

  if (minimum < best.total) {
    best = priceSplit(winningBatches, true);
    options.push(best);
  }

  return { start, best, options, evaluated: candidates.size };
}
