// Coordinates link sharing and opt-in contact actions while isolating each dialog opening.

"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Bell, Check, Copy, ExternalLink, Link2, Mail, Phone, X } from "lucide-react";
import { bands, contactSchema, type Contact, type Row, type Snapshot } from "@infarence/engine";

import {
  contactAvailability,
  createPublicReport,
  submitContact,
  recordCopy,
} from "./report-client";

// Each action records a request only after the visitor submits the corresponding form.
type Mode = "share" | "call" | "alerts" | "email";
type Props = {
  action: NonNullable<Snapshot["summary"]>["action"];
  rows?: readonly Row[];
  savedId?: string;
};

const titles = {
  call: "Request a Meterline call",
  alerts: "Get price alerts",
  email: "Email your report",
  share: "Share your estimate",
};

const messages: Record<string, string> = {
  accepted: "Resend accepted your report email. Check your inbox and spam folder.",
  unavailable: "Email delivery is unavailable. Use the report link below.",
  failed: "We couldn’t confirm email delivery. Retry with the same address or copy the link.",
  pending: "Delivery is still unconfirmed. Check your inbox before trying again in a minute.",
  expired: "The safe retry window has closed. Use your saved link below.",
  not_requested: "No report email was requested.",
};

// Parse only the private form. Saving a link on its own needs no address or consent.
function readContact(form: HTMLFormElement) {
  const data = new FormData(form);
  return contactSchema.safeParse({
    email: data.get("email"),
    company: data.get("company") || undefined,
    role: data.get("role") || undefined,
    band: data.get("band") || undefined,
    delivery: data.has("delivery"),
    followUp: data.has("followUp"),
    alerts: data.has("alerts"),
  });
}

function confirmationMessage(contact: Contact, delivery: string) {
  const requests = [];
  if (contact.followUp) {
    requests.push("call request");
  }
  if (contact.alerts) {
    requests.push("price alert signup");
  }

  const details = requests.length ? " with your " + requests.join(" and ") : "";
  return "Contact saved" + details + ". " + messages[delivery];
}

// A successful report creation remains usable even if the subsequent contact request fails.
function submissionError(reason: string, saved: boolean) {
  if (reason === "rate") {
    return "Too many requests from this network. Try again next minute.";
  }
  if (reason === "conflict") {
    return "Pricing changed during this save. Refresh the estimate before saving again.";
  }
  if (saved) {
    return "Your report is saved. We couldn’t confirm your contact request. Please try again.";
  }
  return "We couldn’t confirm the save. Your estimate is unchanged. Please try again.";
}

function submitLabel(busy: boolean, showForm: boolean, retrying: boolean) {
  if (busy) {
    return "Saving…";
  }
  if (!showForm) {
    return "Create report link";
  }
  return retrying ? "Retry email" : "Save my request";
}

// Use a fresh component key for changed inputs so an edited estimate never reuses an old URL.
export default function Share({ action, rows, savedId }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const saveRequestId = useRef<string | null>(null);
  const session = useRef(0);
  const submittingSession = useRef(0);

  const [mode, setMode] = useState<Mode>("share");
  const [id, setId] = useState(savedId);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [opening, setOpening] = useState(0);
  const [options, setOptions] = useState<"checking" | "offline" | "contact" | "email">("checking");
  const [complete, setComplete] = useState(false);

  const hasContactAction = action === "call" || action === "alerts";
  const path = id ? "/r/" + id : "";
  const showForm = mode !== "share";
  const ready = options === "contact" || options === "email";

  const switchLabel = showForm ? "Share without email" : "Email & contact options";
  const canSubmit = showForm ? ready && !complete : !id;

  // A close event can arrive after the next showModal. Check both the native dialog and
  // the opening captured by this render before continuing any asynchronous action.
  const isCurrentDialog = useCallback(() => {
    return session.current === opening && !!dialog.current?.open;
  }, [opening]);

  // Check configuration before asking for personal data. Ignore stale responses after closing.
  useEffect(() => {
    if (!opening || !showForm) {
      return;
    }

    const controller = new AbortController();
    void contactAvailability(controller.signal)
      .then((availability) => {
        if (isCurrentDialog()) {
          setOptions(availability);
        }
      })
      .catch(() => {
        if (isCurrentDialog()) {
          setOptions("offline");
        }
      });
    return () => controller.abort();
  }, [opening, showForm, isCurrentDialog]);

  // Only the visible dialog holds contact fields. Discard private values on close.
  function openDialog(next: Mode) {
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
  async function ensureReportLink() {
    if (id) {
      return id;
    }
    if (!rows) {
      throw new Error("unavailable");
    }
    saveRequestId.current ??= crypto.randomUUID();

    return createPublicReport(rows, saveRequestId.current);
  }

  // Saving a public report and storing a lead are distinct operations. Keep the link if mail fails.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingSession.current === opening || complete || (showForm && !ready)) {
      return;
    }

    const contact = showForm ? readContact(event.currentTarget) : null;
    setError("");
    setStatus("");
    if (contact && !contact.success) {
      setError(
        contact.error.issues[0]?.path[0] === "email"
          ? "Enter a valid email address."
          : "Choose at least one request and check the optional fields.",
      );
      return;
    }

    submittingSession.current = opening;
    setBusy(true);
    let saved = !!id;
    try {
      const report = await ensureReportLink();
      // A closed form must never start a second request containing the old address.
      if (!isCurrentDialog()) {
        return;
      }
      setId(report);
      saved = true;
      if (!contact) {
        return;
      }

      // Never attach a prior session's success message to a newly opened form.
      const delivery = await submitContact(report, contact.data);
      if (!isCurrentDialog()) {
        return;
      }
      if (!Object.hasOwn(messages, delivery)) {
        throw new Error("unavailable");
      }

      setComplete(delivery !== "failed" && delivery !== "pending");
      setStatus(confirmationMessage(contact.data, delivery));
    } catch (e) {
      if (!isCurrentDialog()) {
        return;
      }
      const reason = e instanceof Error ? e.message : "";
      if (reason === "conflict") {
        saveRequestId.current = null;
      }
      setError(submissionError(reason, saved));
    } finally {
      // A stale request cannot unlock a submission in the new dialog.
      if (isCurrentDialog()) {
        submittingSession.current = 0;
        setBusy(false);
      }
    }
  }

  // Track only a successful copy. A missing clipboard API leaves the URL selectable by hand.
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.origin + path);
      if (!isCurrentDialog()) {
        return;
      }
      setCopied(true);
      if (id) {
        recordCopy(id);
      }
    } catch {
      if (isCurrentDialog()) {
        setError("Select the report link below and copy it manually.");
      }
    }
  }

  // Switching between contact and link-only mode creates a fresh form session.
  function switchMode() {
    if (complete) {
      dialog.current?.close();
      return;
    }
    openDialog(showForm ? "share" : "email");
  }

  return (
    <>
      <div className="share-actions">
        {hasContactAction && (
          <button className="primary" onClick={() => openDialog(action)} aria-haspopup="dialog">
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
          className={hasContactAction ? "secondary" : "primary"}
          onClick={() => openDialog("share")}
          aria-haspopup="dialog"
        >
          <Link2 size={17} />
          {id ? "Share report" : "Save & share"}
        </button>
        {!hasContactAction && (
          <button className="secondary" onClick={() => openDialog("email")} aria-haspopup="dialog">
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
              <h2 id="share-title">{titles[mode]}</h2>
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
              models, application, volumes, assumptions and costs. Workload names, descriptions and
              contact details stay private.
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
              <ContactFields mode={mode} busy={busy} canEmail={options === "email"} />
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
                  <button type="button" onClick={copyLink}>
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                    {copied ? "Copied" : "Copy link"}
                  </button>
                  <a href={path} target="_blank" rel="noreferrer">
                    Open report <ExternalLink size={15} />
                  </a>
                </div>
              </div>
            )}
            {canSubmit && (
              <button type="submit" className="primary mt-5" disabled={busy}>
                {submitLabel(busy, showForm, !!status)}
              </button>
            )}
            <button type="button" className="mode-switch" disabled={busy} onClick={switchMode}>
              {complete ? "Done" : switchLabel}
            </button>
          </form>
        )}
      </dialog>
    </>
  );
}

// Uncontrolled private inputs live only for this dialog opening. The default opt-in
// follows the explicit button the visitor chose, with all other preferences independent.
function ContactFields({ mode, busy, canEmail }: { mode: Mode; busy: boolean; canEmail: boolean }) {
  return (
    <fieldset disabled={busy} className="fields">
      <p>
        Meterline stores your address and optional details privately as a lead. Choose how you want
        to be contacted.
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
            disabled={!canEmail}
            defaultChecked={mode === "email" && canEmail}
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
  );
}
