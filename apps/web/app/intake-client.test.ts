import { it, expect, afterEach, vi } from "vitest";
import { clearIntake, requestDraft, reviewDraft, ttl } from "./intake-client";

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
});
const submit = (text: string) => requestDraft(text, new AbortController().signal);

// Version, exact text, session, expiry and reset are independent invalidation boundaries.
it("reuses only identical, version-matched data in one session for under 30 minutes", async () => {
  vi.useFakeTimers();
  const store = session();
  let version = "v1",
    calls = 0;
  vi.stubGlobal("fetch", async (_: unknown, options: RequestInit) => {
    if (options.method !== "POST") return Response.json({ version });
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
