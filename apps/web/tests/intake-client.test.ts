// Tests the private tab cache and draft conversion without spending provider credits.

import { it, expect, afterEach, vi } from "vitest";
import {
  clearIntake,
  refreshIntakeExpiry,
  requestDraft,
  reviewDraft,
  ttl,
} from "../app/intake-client";

// Isolate the simulated browser session. Only mocked network responses are allowed here.
const row = {
  name: "Support",
  provider: "OpenAI",
  model: null,
  modelMention: null,
  task: "Chat",
  preference: null,
  requests: 20,
  period: "unknown",
  inputTokens: null,
  outputTokens: 0,
  prefix: null,
  delay: 0,
  inferred: ["name"],
};

function session() {
  vi.stubGlobal("location", { hostname: "localhost" });
  vi.stubEnv("NEXT_PUBLIC_API_ORIGIN", "");
  const storage = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, val: string) => storage.set(key, val),
    removeItem: (key: string) => storage.delete(key),
  });
  return storage;
}

afterEach(() => {
  clearIntake();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const submit = (text: string) => requestDraft(text, new AbortController().signal);

// Version, exact text, session, expiry and reset are independent invalidation boundaries.
it("reuses only identical, version-matched data in one session for under 30 minutes", async () => {
  vi.useFakeTimers();
  const store = session();
  let version = "v1",
    calls = 0;
  vi.stubGlobal("fetch", async (_: unknown, options: RequestInit) => {
    if (options.method !== "POST") {
      return Response.json({ version });
    }
    calls++;
    return Response.json({ version, draft: { rows: [row] } });
  });
  const text = "Private description 121";
  expect((await submit(text)).reused).toBe(false);
  expect([...store.values()][0]).not.toContain(text);
  vi.advanceTimersByTime(ttl - 1);
  expect((await submit(text)).reused).toBe(true);
  expect(calls).toBe(1);
  vi.advanceTimersByTime(1);
  expect(store.size).toBe(0);
  expect((await submit(text)).reused).toBe(false);
  expect((await submit(text + " ")).reused).toBe(false);
  expect((await submit(text + " 2")).reused).toBe(false);
  version = "v2";
  expect((await submit(text + " 2")).reused).toBe(false);
  clearIntake();
  expect((await submit(text + " 2")).reused).toBe(false);
  session();
  expect((await submit(text + " 2")).reused).toBe(false);
  expect(calls).toBe(7);
});

// Restore timers on reload and delete expired entries without another submission.
it("clears the cache after reload even when the user never asks for a second draft", async () => {
  vi.useFakeTimers();
  const store = session();
  vi.stubGlobal("fetch", async () => Response.json({ version: "v1", draft: { rows: [row] } }));
  await submit("support");
  vi.clearAllTimers();
  vi.advanceTimersByTime(ttl - 1);
  refreshIntakeExpiry();
  expect(store.size).toBe(1);
  vi.advanceTimersByTime(1);
  expect(store.size).toBe(0);
});

// A missing or insecure production setting fails before sending a description anywhere.
it("disables extraction on a public site without a secure API origin", async () => {
  session();
  vi.stubGlobal("location", { hostname: "public.example" });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(submit("private")).rejects.toThrow("unavailable");
  vi.stubEnv("NEXT_PUBLIC_API_ORIGIN", "http://localhost:4000");
  await expect(submit("private")).rejects.toThrow("unavailable");
  expect(fetch).not.toHaveBeenCalled();
});

// Malformed server data must never be reusable or silently submitted as manual fields.
it("does not store invalid output", async () => {
  const store = session();
  vi.stubGlobal("fetch", async () =>
    Response.json({ version: "a", draft: { rows: [{ ...row, price: 0 }] } }),
  );
  await expect(submit("support")).rejects.toThrow("invalid_output");
  expect(store.size).toBe(0);
});
it("keeps unresolved periods, model, and token counts blank and preserves explicit zeroes", () => {
  expect(
    reviewDraft({ ...row, period: "unknown", task: "Chat", inferred: ["name"] }),
  ).toMatchObject({
    model: "",
    preference: "",
    monthlyRequests: "",
    inputTokens: "",
    outputTokens: "0",
    delay: "0",
  });
});
