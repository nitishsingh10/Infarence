import type { Model } from "./catalog.ts";
import { prefixTokens, type Row } from "./workloads.ts";

// Convert USD/M to integer units per token. Leave five digits for peak mix, discount and commitment.
export const USD = 100_000_000_000_000_000n;

function cost(tokens: number, rate: number) {
  return BigInt(tokens) * BigInt(Math.round(rate * 1_000_000)) * 100_000n;
}

// Never round a fractional request up into an eligible batch, pilot or cache hit.
export const portion = (count: number, percent: number) => Math.floor((count * percent) / 100);

// Compute disjoint token buckets for one destination and service mode.
function charge(row: Row, model: Model, requests: number, batch: boolean, useCache: boolean) {
  const rates = batch ? model.batch : model.online;

  if (!rates) throw new Error("Missing processing rate");

  const band = model.long && row.inputTokens > model.long.above ? model.long : null;

  const inputFactor = band?.inputFactor ?? 1;
  const outputFactor = band?.outputFactor ?? 1;
  const rule = model.cache;
  const prefix = useCache && (!batch || rule?.batchCompatible) ? prefixTokens(row, model) : 0;
  const hitRate = batch ? row.batchHit : row.onlineHit;

  // A cold start is compulsory. The supplied hit rate must already reflect expiry and later misses.
  const hits = prefix
    ? Math.min(portion(requests, hitRate), Math.max(0, requests - (rule?.coldRequests ?? 1)))
    : 0;
  const reads = prefix * hits;
  const writes = prefix * (requests - hits);
  const ordinary = (row.inputTokens - prefix) * requests;
  const output = row.outputTokens * requests;
  const cacheFactor = batch && rule?.batchCompatible ? rates.input / model.online.input : 1;

  // Every rate in a long band applies to the whole request. Storage is zero on the modeled tiers.
  const inputRate = rates.input * inputFactor;
  const outputRate = rates.output * outputFactor;
  const readRate = (rule?.read ?? 0) * cacheFactor * inputFactor;
  const writeRate = (rule?.write ?? 0) * cacheFactor * inputFactor;
  
  // A priced storage scenario covers one shared prefix for 30 days and no idle groups.
  const storage = requests ? cost(prefix, rule?.storagePerMillionHour ?? 0) * 720n : 0n;
  const list =
    cost(ordinary, inputRate) +
    cost(reads, readRate) +
    cost(writes, writeRate) +
    cost(output, outputRate) +
    storage;

  // Off-peak volume receives its published multiplier, never a second batch discount.
  const saving = model.offPeak
    ? (list * BigInt(row.offPeak) * BigInt(Math.round((1 - model.offPeak) * 100))) / 10000n
    : 0n;
  return {
    batch,
    requests,
    prefix,
    hits,
    ordinary,
    reads,
    writes,
    output,
    inputRate,
    outputRate,
    readRate,
    writeRate,
    storage,
    offPeakSaving: saving,
    total: list - saving,
  };
}
export type Group = ReturnType<typeof charge>;

// Compare cached and plain groups separately. Keep the existing setting when prices tie.
function group(
  row: Row,
  model: Model,
  count: number,
  batch: boolean,
  existing: boolean,
  optimize: boolean,
) {
  const plain = charge(row, model, count, batch, false);
  const cached = charge(row, model, count, batch, true);
  const before = existing ? cached : plain;
  const best = cached.total === plain.total ? before : cached.total < plain.total ? cached : plain;
  return { before, after: optimize ? best : before, penalty: cached.total > plain.total };
}

// Price a fixed split, applying the negotiated discount once on the original destination.
function split(
  row: Row,
  model: Model,
  requests: number,
  batches: number,
  original: boolean,
  optimize: boolean,
) {
  const existing = original && row.currentCache;
  const discount = original ? row.discount : 0;
  const groups = [group(row, model, requests - batches, false, existing, optimize)];
  if (batches) groups.push(group(row, model, batches, true, existing, optimize));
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

// Try the current split first, then all online and finally every delay-tolerant request.
export function destination(row: Row, model: Model, requests: number, original: boolean) {
  const existing = original ? portion(requests, row.currentBatch) : 0;
  const start = split(row, model, requests, existing, original, false);
  const candidates = new Set([existing, 0, model.batch ? portion(requests, row.delay) : 0]);
  const options = [...candidates].map((n) => split(row, model, requests, n, original, true));
  const best = options.reduce((a, b) => (b.total < a.total ? b : a), start);
  return { start, best, options };
}
