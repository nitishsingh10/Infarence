import type { Model } from "./catalog.ts";
import { prefixTokens, type Row } from "./workloads.ts";

// Convert USD/M to integer units per token. Leave five digits for peak mix, discount and commitment.
export const USD = 100_000_000_000_000_000n;

function cost(tokens: number, rate: number) {
  return BigInt(tokens) * BigInt(Math.round(rate * 1_000_000)) * 100_000n;
}

// Never round a fractional request up into an eligible batch, pilot or cache hit.
export const portion = (count: number, percent: number) => Math.floor((count * percent) / 100);

// Price a request once per service mode so the search only multiplies counts by integer costs.
function tariff(row: Row, model: Model, batch: boolean, useCache: boolean) {
  const rates = batch ? model.batch : model.online;

  if (!rates) {
    throw new Error("Missing processing rate");
  }

  const band = model.long && row.inputTokens > model.long.above ? model.long : null;

  const inputFactor = band?.inputFactor ?? 1;
  const outputFactor = band?.outputFactor ?? 1;
  const rule = model.cache;
  const prefix = useCache && (!batch || rule?.batchCompatible) ? prefixTokens(row, model) : 0;
  const hitRate = batch ? row.batchHit : row.onlineHit;

  const cacheFactor = batch && rule?.batchCompatible ? rates.input / model.online.input : 1;

  // Every rate in a long band applies to the whole request. Storage is zero on the modeled tiers.
  const inputRate = rates.input * inputFactor;
  const outputRate = rates.output * outputFactor;
  const readRate = (rule?.read ?? 0) * cacheFactor * inputFactor;
  const writeRate = (rule?.write ?? 0) * cacheFactor * inputFactor;

  // Each hit substitutes a read for exactly one prefix write. Empty groups need no storage.
  const write = cost(prefix, writeRate);
  const perMiss =
    cost(row.inputTokens - prefix, inputRate) + write + cost(row.outputTokens, outputRate);
  const hitDelta = cost(prefix, readRate) - write;
  const storage = cost(prefix, rule?.storagePerMillionHour ?? 0) * 720n;
  const offPeak = model.offPeak ? BigInt(row.offPeak * Math.round((1 - model.offPeak) * 100)) : 0n;

  // The hit rate includes expiry and later misses. Force initial writes even for 100% reuse.
  function quote(requests: number) {
    const hits = prefix
      ? Math.min(portion(requests, hitRate), Math.max(0, requests - (rule?.coldRequests ?? 1)))
      : 0;
    const list = perMiss * BigInt(requests) + hitDelta * BigInt(hits) + (requests ? storage : 0n);
    const offPeakSaving = (list * offPeak) / 10000n;
    return { hits, offPeakSaving, total: list - offPeakSaving };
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

export type Group = ReturnType<ReturnType<typeof tariff>["detail"]>;

// A cached group competes with plain processing independently in each service mode.
function service(row: Row, model: Model, batch: boolean) {
  const plain = tariff(row, model, batch, false);
  const cached = tariff(row, model, batch, true);

  function minimum(count: number) {
    const a = plain.quote(count).total;
    const b = cached.quote(count).total;
    return a < b ? a : b;
  }

  // On a tie retain the existing cache choice, including a currently uncached group.
  function group(count: number, existing: boolean, optimize: boolean) {
    const a = plain.detail(count);
    const b = cached.detail(count);
    const before = existing ? b : a;
    const best = b.total === a.total ? before : b.total < a.total ? b : a;
    return { before, after: optimize ? best : before, penalty: b.total > a.total };
  }

  return { minimum, group };
}

type Service = ReturnType<typeof service>;

// Price a fixed split, applying the negotiated discount once on the original destination.
function split(
  row: Row,
  model: Model,
  requests: number,
  batches: number,
  original: boolean,
  optimize: boolean,
  online: Service,
  batch: Service | null,
) {
  const existing = original && row.currentCache;
  const discount = original ? row.discount : 0;
  const groups = [online.group(requests - batches, existing, optimize)];
  if (batches) {
    groups.push(batch!.group(batches, existing, optimize));
  }
  const net = (value: bigint) => (value * BigInt(100 - discount)) / 100n;
  const subtotal = groups.reduce((sum, g) => sum + g.after.total, 0n);
  return {
    model,
    requests,
    batches,
    discount,
    discountAmount: subtotal - net(subtotal),
    beforeCache: net(groups.reduce((sum, g) => sum + g.before.total, 0n)),
    total: net(subtotal),
    groups: groups.map((g) => g.after).filter((g) => g.requests > 0),
    penalty: groups.some((g) => g.penalty),
  };
}

// Whole percentages repeat after at most 100 requests. Use the smallest shared period
// so common assumptions such as 50% and 0% only need two residue classes.
function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

// For one residue class, floor(count * rate / 100) is linear. Separate the empty group
// (no storage), the cold start and the point at which the percentage becomes the hit cap.
function batchCounts(row: Row, model: Model, requests: number, existing: number) {
  const limit = model.batch ? portion(requests, row.delay) : 0;
  const counts = new Set([existing, 0, limit]);
  if (limit < 2 || !model.cache || !prefixTokens(row, model)) {
    return counts;
  }

  const online = row.onlineHit;
  const batch = model.cache.batchCompatible ? row.batchHit : 0;
  const period = 100 / gcd(gcd(100, online), batch);
  const cold = model.cache.coldRequests;
  const cuts = new Set([0, limit + 1]);

  // A boundary at group size n maps to batches n for batch and requests - n + 1 for online.
  function boundaries(rate: number, isBatch: boolean) {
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

  boundaries(online, false);
  boundaries(batch, true);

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

// Preserve the current split on ties, then prefer the existing online and maximum endpoints.
export function destination(row: Row, model: Model, requests: number, original: boolean) {
  const existing = original ? portion(requests, row.currentBatch) : 0;
  const online = service(row, model, false);
  const batch = model.batch && service(row, model, true);
  const bill = (n: number, optimize: boolean) =>
    split(row, model, requests, n, original, optimize, online, batch);
  const start = bill(existing, false);
  const candidates = batchCounts(row, model, requests, existing);

  // Keep only the familiar comparison bills and the winner, even for 30 large workloads.
  const endpoints = new Set([existing, 0, batch ? portion(requests, row.delay) : 0]);
  const options = [...endpoints].map((n) => bill(n, true));
  let best = options.reduce((a, b) => (b.total < a.total ? b : a), start);
  if (batch && candidates.size > endpoints.size) {
    // Apply the original destination's discount once, just as in the detailed bill.
    const factor = BigInt(100 - start.discount);
    let minimum = best.total;
    let winner = best.batches;
    for (const n of candidates) {
      if (endpoints.has(n)) {
        continue;
      }
      const total = ((online.minimum(requests - n) + batch.minimum(n)) * factor) / 100n;
      if (total < minimum) {
        winner = n;
        minimum = total;
      }
    }
    if (minimum < best.total) {
      best = bill(winner, true);
      options.push(best);
    }
  }
  return { start, best, options, evaluated: candidates.size };
}
