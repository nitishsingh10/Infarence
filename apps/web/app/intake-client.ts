// Checks the tab-private extraction cache and sends explicit draft requests to Express.

import {
  monthlyVolume,
  defaults,
  validateExtraction,
  type ExtractedRow,
  type Extraction,
} from "@infarence/engine";
import { browserApiOrigin } from "./api-origin";
import { draft, type Draft } from "./drafts";
import { formatCount } from "./display";

// Cache only the last validated extraction in this tab. Never store the raw description.
const cacheKey = "infarence.intake.v1";
export const ttl = 30 * 60 * 1000;

let expiry: ReturnType<typeof setTimeout> | undefined;

// Also cancel the timer so resetting the editor cannot expire a later draft.
export function clearIntake() {
  clearTimeout(expiry);
  try {
    sessionStorage.removeItem(cacheKey);
  } catch {
    /* Storage may be disabled in private browsing. */
  }
}

// A digest covers every character, including whitespace, and the backend contract version.
async function fingerprint(text: string, version: string) {
  if (!globalThis.crypto?.subtle) {
    return null;
  }
  const bytes = new TextEncoder().encode(JSON.stringify([version, text]));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Reloading a tab loses its timers but preserves storage. Restore only the original time remaining.
export function refreshIntakeExpiry(): { key: string; draft: unknown } | null {
  try {
    const raw = sessionStorage.getItem(cacheKey);
    if (!raw) {
      return null;
    }
    const entry = JSON.parse(raw);
    const age = Date.now() - entry.created;
    if (!Number.isSafeInteger(entry.created) || age < 0 || age >= ttl) {
      clearIntake();
      return null;
    }
    clearTimeout(expiry);
    expiry = setTimeout(clearIntake, ttl - age);
    return entry;
  } catch {
    clearIntake();
    return null;
  }
}

// Recheck expiry on every read, even if a background tab's timer was suspended.
function readCachedExtraction(text: string, key: string | null): Extraction | null {
  const entry = refreshIntakeExpiry();
  if (!key || entry?.key !== key) {
    return null;
  }
  try {
    return validateExtraction(entry.draft, text);
  } catch {
    clearIntake();
    return null;
  }
}

// Keep the original timestamp when reading a hit. Only a successful new extraction
// starts another 30-minute window. Storage failures leave the reviewed draft usable.
function cacheExtraction(key: string, draft: Extraction) {
  clearIntake();
  try {
    sessionStorage.setItem(cacheKey, JSON.stringify({ key, created: Date.now(), draft }));
    expiry = setTimeout(clearIntake, ttl);
  } catch {
    // Private browsing may disable storage.
  }
}

// This inexpensive request invalidates an old tab cache after a prompt or catalog release.
async function fetchExtractionVersion(url: URL, options: RequestInit): Promise<string> {
  const response = await fetch(url + "/version", options);
  if (!response.ok) {
    throw new Error("unavailable");
  }

  const { version } = await response.json();
  if (typeof version !== "string" || !version) {
    throw new Error("unavailable");
  }
  return version;
}

/**
 * Handle one explicit draft request. A fresh, revalidated cache hit avoids a paid POST.
 * Cancellation and the deadline cover both network calls. Never retry a paid extraction.
 */
export async function requestDraft(description: string, cancel: AbortSignal) {
  const { base, local } = browserApiOrigin();
  const url = new URL("/intake", base);
  if (!local && url.protocol !== "https:") {
    throw new Error("unavailable");
  }

  const signal = AbortSignal.any([cancel, AbortSignal.timeout(32000)]);
  const options = { signal, cache: "no-store", credentials: "omit", redirect: "error" } as const;
  const version = await fetchExtractionVersion(url, options);
  const key = await fingerprint(description, version);
  signal.throwIfAborted();
  const hit = readCachedExtraction(description, key);
  if (hit) {
    return { draft: hit, reused: true };
  }

  // Do not retry a paid attempt. Validate the returned data again before writing session storage.
  const response = await fetch(url, {
    ...options,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ description }),
  });
  if (response.status === 413) {
    throw new Error("description");
  }
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error);
  }
  if (result.version !== version) {
    throw new Error("changed");
  }

  signal.throwIfAborted();
  let data: Extraction;
  try {
    data = validateExtraction(result.draft, description);
  } catch {
    throw new Error("invalid_output");
  }

  if (key) {
    cacheExtraction(key, data);
  }
  return { draft: data, reused: false };
}

// Build editable strings with blanks for unknowns. Advanced options use the same manual defaults.
export function reviewDraft(row: ExtractedRow): Draft {
  const displayCount = (value: number | null) => (value === null ? "" : formatCount(value));
  return {
    ...draft(defaults),
    name: row.name,
    provider: row.provider ?? "",
    model: row.model ?? "",
    task: row.task ?? "",
    preference: row.preference ?? "",
    monthlyRequests: displayCount(monthlyVolume(row)),
    inputTokens: displayCount(row.inputTokens),
    outputTokens: displayCount(row.outputTokens),
    prefix: displayCount(row.prefix),
    delay: displayCount(row.delay),
  };
}

// Explain only known errors. Never render a provider response, database error or private prompt.
const messages: Record<string, string> = {
  unavailable: "AI intake is not configured or is temporarily unavailable.",
  description: "Enter a shorter workload description, up to 4,000 characters.",
  invalid_output:
    "We couldn’t verify the AI draft. Try a clearer description with at most eight workloads.",
  provider: "The AI provider couldn’t complete this request.",
  provider_limit: "The AI provider is busy. Try again later.",
  timeout: "The AI request timed out. It won’t be retried automatically.",
  rate: "Too many drafts from this network. Try again next minute.",
  budget: "The shared daily AI allowance is exhausted. It resets at midnight UTC.",
  rollover: "AI intake pauses in the last minute before midnight UTC. Try again after midnight.",
  unverified: "We couldn’t verify the AI spending limit, so extraction is paused.",
  changed:
    "The extraction settings changed during this request. Please review your description and try again.",
};

export function explainFailure(error: unknown) {
  const key =
    error instanceof Error ? (error.name === "TimeoutError" ? "timeout" : error.message) : "";
  return Object.hasOwn(messages, key)
    ? messages[key]!
    : "Couldn’t reach AI intake. Check your connection or try later.";
}
