// Serves latest USD exchange rates with live ECB/open-ER lookup and a dated fallback.

import { NextResponse } from "next/server";

export const supportedCodes = [
  "USD",
  "EUR",
  "GBP",
  "INR",
  "JPY",
  "CAD",
  "AUD",
  "SGD",
  "CHF",
] as const;

export type CurrencyCode = (typeof supportedCodes)[number];

export type ForexSnapshot = {
  base: "USD";
  date: string;
  source: "frankfurter" | "er-api" | "fallback";
  rates: Record<CurrencyCode, number>;
};

// Snapshot verified on 2026-12-24 as an offline-safe reference fallback.
const fallbackRates: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.9365,
  GBP: 0.78357,
  INR: 92.85,
  JPY: 161.76,
  CAD: 1.4381,
  AUD: 1.5393,
  SGD: 1.3012,
  CHF: 0.86617,
};

function sanitizeRates(raw: Record<string, unknown>): Record<CurrencyCode, number> | null {
  const next = { ...fallbackRates };
  for (const code of supportedCodes) {
    if (code === "USD") {
      continue;
    }
    const value = raw[code];
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
      return null;
    }
    next[code] = value;
  }
  return next;
}

async function fetchFrankfurter(): Promise<ForexSnapshot | null> {
  try {
    const query = supportedCodes.filter((c) => c !== "USD").join(",");
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=USD&symbols=${query}`, {
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 3600 },
    });
    if (!res.ok) {
      return null;
    }
    const data = (await res.json()) as { date?: unknown; rates?: Record<string, unknown> };
    const rates = data?.rates ? sanitizeRates(data.rates) : null;
    if (!rates || typeof data.date !== "string") {
      return null;
    }
    return { base: "USD", date: data.date, source: "frankfurter", rates };
  } catch {
    return null;
  }
}

async function fetchOpenErApi(): Promise<ForexSnapshot | null> {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 3600 },
    });
    if (!res.ok) {
      return null;
    }
    const data = (await res.json()) as {
      result?: unknown;
      time_last_update_utc?: unknown;
      rates?: Record<string, unknown>;
    };
    if (data?.result !== "success" || !data.rates) {
      return null;
    }
    const rates = sanitizeRates(data.rates);
    if (!rates) {
      return null;
    }
    const parsedDate =
      typeof data.time_last_update_utc === "string"
        ? new Date(data.time_last_update_utc).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
    return { base: "USD", date: parsedDate, source: "er-api", rates };
  } catch {
    return null;
  }
}

export async function GET() {
  const live = (await fetchFrankfurter()) ?? (await fetchOpenErApi());
  const payload: ForexSnapshot = live ?? {
    base: "USD",
    date: "2026-12-24",
    source: "fallback",
    rates: fallbackRates,
  };

  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
