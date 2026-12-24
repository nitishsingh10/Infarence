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

type CurrencyState = {
  currency: CurrencyFormat;
  code: CurrencyCode;
  forex: ForexSnapshot | null;
  loading: boolean;
  setCode: (next: CurrencyCode) => void;
};

const CurrencyContext = createContext<CurrencyState>({
  currency: usdFormat,
  code: "USD",
  forex: null,
  loading: false,
  setCode: () => {},
});

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [code, setCodeState] = useState<CurrencyCode>("USD");
  const [forex, setForex] = useState<ForexSnapshot | null>(null);
  const [loading, setLoading] = useState(false);

  const loadRates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/forex", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as ForexSnapshot;
        if (data?.rates?.USD === 1) {
          setForex(data);
        }
      }
    } catch {
      // Keep USD cleanly if offline or aborted.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved && saved !== "USD" && currencyCatalog.some((c) => c.code === saved)) {
          setCodeState(saved as CurrencyCode);
          void loadRates();
        }
      } catch {
        // Ignore storage failures.
      }
    });
  }, [loadRates]);

  function setCode(next: CurrencyCode) {
    setCodeState(next);
    try {
      if (next === "USD") {
        localStorage.removeItem(storageKey);
      } else {
        localStorage.setItem(storageKey, next);
      }
    } catch {
      // Ignore storage failures.
    }
    if (next !== "USD" && !forex) {
      void loadRates();
    }
  }

  const meta = currencyCatalog.find((item) => item.code === code) ?? currencyCatalog[0]!;
  const rate = code === "USD" ? 1 : (forex?.rates[code] ?? 1);
  // Wait for the live rate before switching symbols from USD so amounts never show the wrong unit.
  const activeCurrency: CurrencyFormat =
    code === "USD" || forex ? { code: meta.code, symbol: meta.symbol, rate } : usdFormat;

  return (
    <CurrencyContext.Provider value={{ currency: activeCurrency, code, forex, loading, setCode }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext);
}

/** Compact currency selector + live forex rate disclosure. */
export function CurrencyPicker({ compact = false }: { compact?: boolean }) {
  const { code, currency, forex, loading, setCode } = useCurrency();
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
      {code !== "USD" && (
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
