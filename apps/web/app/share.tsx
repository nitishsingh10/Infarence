"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Bell, Check, Copy, ExternalLink, Link2, Mail, Phone, X } from "lucide-react";
import {
  bands,
  contactSchema,
  publicRows,
  reportId,
  type Row,
  type Snapshot,
} from "@infarence/engine";

// Use the configured Express origin only. Deployed clients never fall back to the visitor's computer.
async function reportRequest(path: string, body?: unknown) {
  const check = path === "/availability";
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const base = process.env.NEXT_PUBLIC_API_ORIGIN || (local ? "http://localhost:4000" : "");
  if (!base || (!local && !base.startsWith("https://"))) {
    throw new Error("unavailable");
  }
  const response = await fetch(new URL("/reports" + path, base), {
    method: check ? "GET" : "POST",
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(check ? 5000 : 25000),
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

// Each action records a request only after the visitor submits the corresponding form.
type Mode = "share" | "call" | "alerts" | "email";
type Props = {
  action: NonNullable<Snapshot["summary"]>["action"];
  rows?: readonly Row[];
  savedId?: string;
};
const messages: Record<string, string> = {
  accepted: "Resend accepted your report email. Check your inbox and spam folder.",
  unavailable: "Email delivery is unavailable. Use the report link below.",
  failed: "We couldn’t confirm email delivery. Retry with the same address or copy the link.",
  pending: "Delivery is still unconfirmed. Check your inbox before trying again in a minute.",
  expired: "The safe retry window has closed. Use your saved link below.",
  not_requested: "No report email was requested.",
};

// Use a fresh component key for changed inputs so an edited estimate never reuses an old URL.
export default function Share({ action, rows, savedId }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const retry = useRef<string | null>(null);
  const session = useRef(0);
  const lock = useRef(0);
  const [mode, setMode] = useState<Mode>("share");
  const [id, setId] = useState(savedId);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [opening, setOpening] = useState(0);
  const [options, setOptions] = useState<"checking" | "offline" | "contact" | "email">("checking");
  const [complete, setComplete] = useState(false);
  const special = action === "call" || action === "alerts";
  const path = id ? "/r/" + id : "";
  const showForm = mode !== "share";
  const ready = options === "contact" || options === "email";

  // A close event can arrive after the next showModal. Check both the native dialog and
  // the opening captured by this render before continuing any asynchronous action.
  const current = useCallback(() => {
    return session.current === opening && !!dialog.current?.open;
  }, [opening]);

  // Check configuration before asking for personal data. Ignore stale responses after closing.
  useEffect(() => {
    if (!opening || !showForm) {
      return;
    }
    void reportRequest("/availability")
      .then((result) => {
        if (current()) {
          setOptions(
            result?.contact !== true ? "offline" : result.delivery === true ? "email" : "contact",
          );
        }
      })
      .catch(() => {
        if (current()) {
          setOptions("offline");
        }
      });
  }, [opening, showForm, current]);

  // Only the visible dialog holds contact fields. Discard private values on close.
  function show(next: Mode) {
    setOpening(++session.current);
    setBusy(false);
    setOptions("checking");
    setComplete(false);
    setError("");
    setStatus("");
    setCopied(false);
    setMode(next);
    dialog.current?.showModal();
  }

  // Reuse the same request ID on a lost response. Never submit prices or identifying names.
  async function save() {
    if (id) {
      return id;
    }
    if (!rows) {
      throw new Error("unavailable");
    }
    retry.current ??= crypto.randomUUID();
    const result = await reportRequest("", { requestId: retry.current, rows: publicRows(rows) });
    return reportId.parse(result?.id);
  }

  // Saving a public report and storing a lead are distinct operations. Keep the link if mail fails.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current === opening || complete || (showForm && !ready)) {
      return;
    }
    const data = new FormData(event.currentTarget);
    const contact = contactSchema.safeParse({
      email: data.get("email"),
      company: data.get("company") || undefined,
      role: data.get("role") || undefined,
      band: data.get("band") || undefined,
      delivery: data.has("delivery"),
      followUp: data.has("followUp"),
      alerts: data.has("alerts"),
    });
    setError("");
    setStatus("");
    if (showForm && !contact.success) {
      setError(
        contact.error.issues[0]?.path[0] === "email"
          ? "Enter a valid email address."
          : "Choose at least one request and check the optional fields.",
      );
      return;
    }
    lock.current = opening;
    setBusy(true);
    let saved = !!id;
    try {
      const report = await save();
      // A closed form must never start a second request containing the old address.
      if (!current()) {
        return;
      }
      setId(report);
      saved = true;
      if (!showForm || !contact.success) {
        return;
      }
      const result = await reportRequest("/" + report + "/contact", contact.data);
      if (!current()) {
        return;
      }
      if (result?.stored !== true || !Object.hasOwn(messages, result.delivery)) {
        throw new Error("unavailable");
      }
      // Once confirmed, remove the private fields and avoid inviting another submission.
      setComplete(result.delivery !== "failed" && result.delivery !== "pending");
      const requests = [
        contact.data.followUp ? "call request" : "",
        contact.data.alerts ? "price alert signup" : "",
      ].filter(Boolean);
      setStatus(
        "Contact saved" +
          (requests.length ? " with your " + requests.join(" and ") : "") +
          ". " +
          messages[result.delivery],
      );
    } catch (e) {
      if (!current()) {
        return;
      }
      const reason = e instanceof Error ? e.message : "";
      if (reason === "conflict") {
        retry.current = null;
      }
      setError(
        reason === "rate"
          ? "Too many requests from this network. Try again next minute."
          : reason === "conflict"
            ? "Pricing changed during this save. Refresh the estimate before saving again."
            : saved
              ? "Your report is saved. We couldn’t confirm your contact request. Please try again."
              : "We couldn’t confirm the save. Your estimate is unchanged. Please try again.",
      );
    } finally {
      // A stale request cannot unlock a submission in the new dialog.
      if (current()) {
        lock.current = 0;
        setBusy(false);
      }
    }
  }

  // Track only a successful copy. A missing clipboard API leaves the URL selectable by hand.
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin + path);
      if (!current()) {
        return;
      }
      setCopied(true);
      void reportRequest("/" + id + "/copied").catch(() => {
        /* Analytics never block the visitor. */
      });
    } catch {
      if (current()) {
        setError("Select the report link below and copy it manually.");
      }
    }
  }

  return (
    <>
      <div className="share-actions">
        {special && (
          <button className="primary" onClick={() => show(action)} aria-haspopup="dialog">
            {action === "call" ? (
              <>
                <Phone size={16} />
                Request a Meterline call
              </>
            ) : (
              <>
                <Bell size={16} />
                Get price alerts
              </>
            )}
          </button>
        )}
        <button
          className={special ? "secondary" : "primary"}
          onClick={() => show("share")}
          aria-haspopup="dialog"
        >
          <Link2 size={17} />
          {id ? "Share report" : "Save & share"}
        </button>
        {!special && (
          <button className="secondary" onClick={() => show("email")} aria-haspopup="dialog">
            <Mail size={16} />
            Email report
          </button>
        )}
      </div>
      <dialog
        ref={dialog}
        className="sharing"
        aria-labelledby="share-title"
        onClose={(event) => {
          if (!event.currentTarget.open) {
            setOpening(0);
          }
        }}
      >
        {opening !== 0 && (
          <form key={opening} onSubmit={submit}>
            <div className="flex items-center justify-between gap-2">
              <h2 id="share-title">
                {mode === "call"
                  ? "Request a Meterline call"
                  : mode === "alerts"
                    ? "Get price alerts"
                    : showForm
                      ? "Email your report"
                      : "Share your estimate"}
              </h2>
              <button
                type="button"
                aria-label="Close sharing"
                onClick={() => dialog.current?.close()}
              >
                <X size={22} />
              </button>
            </div>
            {/* Explain the publication boundary before saving or collecting an address. */}
            <p>
              {id
                ? "Anyone with the link can see"
                : "Saving creates a public link. Anyone with it can see"}{" "}
              models, volumes, assumptions and costs. Workload names, descriptions and contact
              details stay private.
            </p>
            {/* A link works independently of the mailer. Keep calls and alerts opt-in. */}
            {showForm && options === "checking" && <p role="status">Checking contact options…</p>}
            {showForm && options === "offline" && (
              <p role="alert">Contact options are unavailable. Please try again later.</p>
            )}
            {showForm && options === "contact" && !complete && (
              <p className="saved-note">
                Email delivery is unavailable. You can still save a link without email, request a
                call or sign up for price alerts.
              </p>
            )}
            {showForm && ready && !complete && (
              <fieldset disabled={busy} className="fields">
                <p>
                  Meterline stores your address and optional details privately as a lead. Choose how
                  you want to be contacted.
                </p>
                <div>
                  <label htmlFor="lead-email">Email address</label>
                  <div className="control">
                    <input
                      id="lead-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      required
                    />
                  </div>
                </div>
                <details>
                  <summary>Company details (optional)</summary>
                  <div className="fields">
                    <div className="pair">
                      {["Company", "Role"].map((label) => (
                        <div key={label}>
                          <label htmlFor={label}>{label}</label>
                          <div className="control">
                            <input id={label} name={label.toLowerCase()} maxLength={100} />
                          </div>
                        </div>
                      ))}
                    </div>
                    <div>
                      <label htmlFor="band">Monthly AI spend</label>
                      <select id="band" name="band">
                        <option value="">Prefer not to say</option>
                        {bands.map((band) => (
                          <option key={band}>{band}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </details>
                {/* Only a deliberate request can authorize each independent contact purpose. */}
                <div className="grid gap-1">
                  <label className="toggle">
                    <input
                      type="checkbox"
                      name="delivery"
                      disabled={options !== "email"}
                      defaultChecked={mode === "email" && options === "email"}
                    />
                    Email me the report link
                  </label>
                  <label className="toggle">
                    <input type="checkbox" name="followUp" defaultChecked={mode === "call"} />
                    Contact me to arrange a Meterline call
                  </label>
                  <label className="toggle">
                    <input type="checkbox" name="alerts" defaultChecked={mode === "alerts"} />
                    Sign me up for model price drops
                  </label>
                </div>
              </fieldset>
            )}
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            {status && (
              <p role="status" className="saved-note">
                {status}
              </p>
            )}
            {/* Keep sharing free and available without ever opening the lead form. */}
            {id && (
              <div className="saved-link">
                <label htmlFor="public-link">Saved report link</label>
                <div className="control">
                  <input
                    readOnly
                    id="public-link"
                    value={location.origin + path}
                    onFocus={(e) => e.target.select()}
                  />
                </div>
                <div className="flex justify-between gap-3 mt-2">
                  <button type="button" onClick={copy}>
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                    {copied ? "Copied" : "Copy link"}
                  </button>
                  <a href={path} target="_blank" rel="noreferrer">
                    Open report <ExternalLink size={15} />
                  </a>
                </div>
              </div>
            )}
            {(!showForm ? !id : ready && !complete) && (
              <button type="submit" className="primary mt-5" disabled={busy}>
                {busy
                  ? "Saving…"
                  : showForm
                    ? status
                      ? "Retry email"
                      : "Save my request"
                    : "Create report link"}
              </button>
            )}
            <button
              type="button"
              className="mode-switch"
              disabled={busy}
              onClick={() =>
                complete ? dialog.current?.close() : show(showForm ? "share" : "email")
              }
            >
              {complete ? "Done" : showForm ? "Share without email" : "Email & contact options"}
            </button>
          </form>
        )}
      </dialog>
    </>
  );
}
