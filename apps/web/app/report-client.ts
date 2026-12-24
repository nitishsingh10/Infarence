// Browser transport for public report creation, private contact requests and link copy events.

import { publicRows, reportId, type Contact, type Row } from "@infarence/engine";
import { browserApiOrigin } from "./api-origin";

// Use the configured Express origin only. Deployed clients never fall back to the visitor's computer.
async function reportRequest(path: string, body?: unknown, signal = AbortSignal.timeout(25000)) {
  const checkingAvailability = path === "/availability";
  const { base, local } = browserApiOrigin();
  if (!local && !base.startsWith("https://")) {
    throw new Error("unavailable");
  }

  const response = await fetch(new URL("/reports" + path, base), {
    method: checkingAvailability ? "GET" : "POST",
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    signal,
    ...(body
      ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  });

  if (response.status === 429) {
    throw new Error("rate");
  }
  if (response.status === 409) {
    throw new Error("conflict");
  }
  if (!response.ok) {
    throw new Error("unavailable");
  }

  return response.status === 204 ? null : response.json();
}

// Never collect an email address until the API confirms the private store is reachable.
export async function contactAvailability(cancel: AbortSignal) {
  // A cold database may wake just after the server’s 1.5-second probe. Retry
  // only an explicit negative readiness result, sharing one five-second budget.
  // Never repeat a save, email or contact submission here.
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(5000)]);
  let result = await reportRequest("/availability", undefined, signal);
  if (result?.contact === false) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    signal.throwIfAborted();
    result = await reportRequest("/availability", undefined, signal);
  }
  if (result?.contact !== true) {
    return "offline";
  }
  return result.delivery === true ? "email" : "contact";
}

// Send only confirmed public inputs. Express recalculates all costs before saving.
export async function createPublicReport(rows: readonly Row[], requestId: string) {
  const result = await reportRequest("", { requestId, rows: publicRows(rows) });
  return reportId.parse(result?.id);
}

// A lead can be stored even when the mail provider is unavailable or times out.
export async function submitContact(id: string, contact: Contact) {
  const result = await reportRequest("/" + id + "/contact", contact);
  if (result?.stored !== true) {
    throw new Error("unavailable");
  }
  return result.delivery as string;
}

// Clipboard analytics are best-effort and never include the visitor's private fields.
export function recordCopy(id: string) {
  void reportRequest("/" + id + "/copied").catch(() => {
    // A logging failure does not undo the successful clipboard write.
  });
}
