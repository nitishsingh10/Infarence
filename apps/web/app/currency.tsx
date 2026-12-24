// Manages the visitor's chosen display currency and fetches latest USD forex rates on demand.

"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { CurrencyCode, ForexSnapshot } from "./api/forex/route";
import { usdFormat, type CurrencyFormat } from "./amounts";

export const currencyCatalog: ReadonlyArray<{
  code: CurrencyCode;
  symbol: string;
  label: string;
}> = [
  { code: "USD", symbol: "$", label: "US Dollar" },
  { code: "EUR", symbol: "€", label: "Euro" },
  { code: "GBP", symbol: "£", label: "British Pound" },
  { code: "INR", symbol: "₹", label: "Indian Rupee" },
  { code: "JPY", symbol: "¥", label: "Japanese Yen" },
  { code: "CAD", symbol: "C$", label: "Canadian Dollar" },
  { code: "AUD", symbol: "A$", label: "Australian Dollar" },
  { code: "SGD", symbol: "S$", label: "Singapore Dollar" },
  { code: "CHF", symbol: "CHF ", label: "Swiss Franc" },
];

const storageKey = "infarence.currency";
let memoryCode: CurrencyCode | null = null;

type CurrencyState = {
  currency: CurrencyFormat;
  code: CurrencyCode;
  forex: ForexSnapshot | null;
  loading: boolean;
  error: string;
  setCode: (next: CurrencyCode) => void;
};

const CurrencyContext = createContext<CurrencyState>({
  currency: usdFormat,
  code: "USD",
  forex: null,
  loading: false,
  error: "",
  setCode: () => {},
});

function hasValidRate(data: ForexSnapshot | null, code: CurrencyCode) {
  if (!data || data.rates?.USD !== 1) {
    return false;
  }
  const rate = data.rates[code];
  return typeof rate === "number" && Number.isFinite(rate) && rate > 0;
}

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [code, setCodeState] = useState<CurrencyCode>("USD");
  const [forex, setForex] = useState<ForexSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadRates = useCallback(async (requestedCode: CurrencyCode) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/forex", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as ForexSnapshot;
        if (hasValidRate(data, requestedCode)) {
          setForex(data);
          return;
        }
      }
      throw new Error("FX unavailable");
    } catch {
      // Revert back to USD transparently so display code and numeric currency never diverge.
      memoryCode = "USD";
      setCodeState("USD");
      setError(`Could not load ${requestedCode} exchange rate. Showing amounts in USD.`);
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // Ignore storage failures.
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      let initial = memoryCode;
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved && currencyCatalog.some((c) => c.code === saved)) {
          initial = saved as CurrencyCode;
        }
      } catch {
        // Ignore storage failures and rely on memoryCode.
      }
      if (initial && initial !== "USD") {
        setCodeState(initial);
        void loadRates(initial);
      }
    });
  }, [loadRates]);

  function setCode(next: CurrencyCode) {
    setError("");
    memoryCode = next;
    if (next === "USD") {
      setCodeState("USD");
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // Ignore storage failures.
      }
      return;
    }

    if (forex && !hasValidRate(forex, next)) {
      void loadRates(next);
      return;
    }

    setCodeState(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Ignore storage failures.
    }
    if (!forex) {
      void loadRates(next);
    }
  }

  const meta = currencyCatalog.find((item) => item.code === code) ?? currencyCatalog[0]!;
  const rateReady = code === "USD" || hasValidRate(forex, code);
  const activeCurrency: CurrencyFormat = rateReady
    ? { code: meta.code, symbol: meta.symbol, rate: code === "USD" ? 1 : forex!.rates[code] }
    : usdFormat;
  const effectiveCode: CurrencyCode = rateReady ? code : "USD";

  return (
    <CurrencyContext.Provider
      value={{ currency: activeCurrency, code: effectiveCode, forex, loading, error, setCode }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext);
}

/** Compact currency selector + live forex rate disclosure. */
export function CurrencyPicker({ compact = false }: { compact?: boolean }) {
  const { code, currency, forex, loading, error, setCode } = useCurrency();
  const sourceLabel =
    forex?.source === "frankfurter"
      ? "ECB"
      : forex?.source === "er-api"
        ? "ExchangeRate-API"
        : "Reference";

  return (
    <div className={`currency-picker ${compact ? "is-compact" : ""}`}>
      <label className="sr-only" htmlFor="currency-select">
        Display currency
      </label>
      <select
        id="currency-select"
        aria-label="Display currency"
        value={code}
        onChange={(event) => setCode(event.target.value as CurrencyCode)}
      >
        {currencyCatalog.map((item) => (
          <option key={item.code} value={item.code}>
            {item.code}
          </option>
        ))}
      </select>
      {error && (
        <span className="forex-error" role="alert">
          {error}
        </span>
      )}
      {!error && code !== "USD" && (
        <span className="forex-note" role="status">
          {loading && !forex
            ? "Fetching FX…"
            : forex
              ? `1 USD = ${currency.symbol}${forex.rates[code].toLocaleString("en-US", { maximumFractionDigits: 4 })} · ${sourceLabel} ${forex.date}`
              : ""}
        </span>
      )}
    </div>
  );
}
