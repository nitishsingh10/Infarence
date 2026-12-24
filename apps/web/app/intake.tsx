// Keeps AI suggestions in a temporary dialog until every row is reviewed and confirmed.

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Compass, Sparkles, X } from "lucide-react";
import { monthlyAverage, type ExtractedRow } from "@infarence/engine";
import { validate, type Draft } from "./drafts";
import { suggestedApplication } from "./usage-profiles";
import GuidedEstimate from "./guided-estimate";
import WorkloadFields from "./workload-fields";
import { formatCount, readCount } from "./display";
import { explainFailure, refreshIntakeExpiry, requestDraft, reviewDraft } from "./intake-client";

// Only a confirmed set of editable fields can cross into the manual estimator.
type Props = {
  count: number;
  personalCount: number;
  apply: (rows: Draft[], replace: boolean) => void;
};

type Result = Awaited<ReturnType<typeof requestDraft>>;

// Keep the opener mounted so native dialog focus restoration works after a cancel or confirmation.
export default function Intake(props: Props) {
  const [mode, setMode] = useState<"guided" | "precise" | null>(null);

  useEffect(() => {
    // Prune expired drafts even if this visit stays entirely in the manual form.
    refreshIntakeExpiry();
    window.addEventListener("pageshow", refreshIntakeExpiry);
    return () => window.removeEventListener("pageshow", refreshIntakeExpiry);
  }, []);

  return (
    <>
      <div className="intake-options">
        <button className="describe" aria-haspopup="dialog" onClick={() => setMode("guided")}>
          <Compass size={18} />
          <span>
            Guided estimate<small>No token counts needed</small>
          </span>
        </button>
        <button className="describe" aria-haspopup="dialog" onClick={() => setMode("precise")}>
          <Sparkles size={17} /> Describe workloads with AI
        </button>
      </div>
      {mode && <IntakeDialog {...props} guided={mode === "guided"} dismiss={() => setMode(null)} />}
    </>
  );
}

// Unmounting discards all unconfirmed edits and clears the raw description.
function IntakeDialog({
  dismiss,
  apply,
  guided,
  ...props
}: Props & { guided: boolean; dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewRoutine, setReviewRoutine] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    // Never continue a browser request after navigating away.
    dialog.current?.showModal();
    return () => pending.current?.abort();
  }, []);

  // One explicit click starts one request. An aborted request cannot update a later dialog.
  async function create() {
    if (pending.current || !text.trim()) {
      return;
    }
    const attempt = new AbortController();
    pending.current = attempt;
    setBusy(true);
    setError("");
    try {
      const data = await requestDraft(text, attempt.signal);
      if (!attempt.signal.aborted) {
        // Keep multi-workload drafts together. A routine describes only one activity.
        setResult(data);
        setReviewRoutine(guided && data.draft.rows.length === 1);
      }
    } catch (error) {
      if (!attempt.signal.aborted) {
        setError(explainFailure(error));
      }
    } finally {
      pending.current = null;
      if (!attempt.signal.aborted) {
        setBusy(false);
      }
    }
  }

  // Closing cannot undo a paid request that has already reached the backend.
  function close() {
    pending.current?.abort();
    dialog.current?.close();
  }

  function confirm(rows: Draft[], replace: boolean) {
    apply(rows, replace);
    close();
  }

  const showGuide = reviewRoutine || (guided && !result);

  return (
    <dialog
      className="intake"
      ref={dialog}
      onCancel={close}
      onClose={dismiss}
      aria-labelledby="intake-heading"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="intake-heading">
          {showGuide ? <Compass size={20} /> : <Sparkles size={20} />}
          {showGuide ? "Guided estimate" : result ? "Review AI draft" : "Describe your workloads"}
        </h2>
        <button aria-label="Close draft" onClick={close}>
          <X size={22} />
        </button>
      </div>
      {/* Keep the source visible for corrections without ever copying it into the saved report. */}
      {/* Keep partially edited AI fields mounted while trying the optional guide. */}
      {result && (!guided || result.draft.rows.length > 1) && (
        <div hidden={reviewRoutine}>
          <Review
            {...props}
            result={result}
            text={text}
            apply={confirm}
            tryGuide={() => setReviewRoutine(true)}
          />
        </div>
      )}
      {reviewRoutine ? (
        <GuidedEstimate
          {...props}
          text={text}
          source={result?.draft.rows[0]}
          apply={confirm}
          back={() => {
            setReviewRoutine(false);
            if (guided) {
              setResult(null);
            }
            dialog.current?.scrollTo(0, 0);
          }}
        />
      ) : (
        !result && (
          <>
            {guided ? (
              <p>
                Tell us about one activity, how long it takes and how often you do it. Or leave this
                blank and answer a few questions.
              </p>
            ) : (
              <p>
                Include the model, request volume and time period, average tokens per request, and
                what can wait 24 hours. Describe up to eight workloads.
              </p>
            )}
            <div className="mt-5 flex justify-between">
              <label htmlFor="description">Workload description</label>
              <span className="hint">{formatCount(text.length)} / 4,000</span>
            </div>
            <textarea
              id="description"
              rows={guided ? 3 : 5}
              maxLength={4000}
              value={text}
              readOnly={busy}
              aria-describedby="privacy"
              onChange={(event) => setText(event.target.value)}
              placeholder={
                guided
                  ? "I use Antigravity for three hours on weekdays with the Google Cloud API."
                  : "Our support bot uses GPT-5.4 mini for 20,000 chats per month. Each chat averages " +
                    "900 input and 150 output tokens. All replies are live."
              }
            />
            <p id="privacy">
              {guided
                ? "Continue works on this device. Choose “Use AI” to send the description to Groq for task and model suggestions."
                : "Creating a draft sends this description to Groq."}{" "}
              Leave out secrets and personal data. Valid AI drafts are cached in this tab for up to
              30 minutes.
            </p>
            {/* Failure never changes the manual form or triggers an automatic retry. */}
            {error && (
              <p role="alert" className="error">
                {error} Your workloads are unchanged.
              </p>
            )}
            {guided ? (
              <div className="intake-actions">
                <button disabled={busy || !text.trim()} onClick={create}>
                  {busy ? "Creating draft…" : "Use AI"}
                </button>
                <button className="primary" disabled={busy} onClick={() => setReviewRoutine(true)}>
                  Continue <ArrowRight size={16} />
                </button>
              </div>
            ) : (
              <>
                <button className="mt-2" disabled={busy} onClick={() => setReviewRoutine(true)}>
                  Missing token counts? Try a guided estimate
                </button>
                <div className="intake-actions">
                  <button onClick={close}>{busy ? "Cancel" : "Use manual form"}</button>
                  <button
                    className="primary"
                    onClick={create}
                    disabled={busy || !text.trim()}
                    aria-live="polite"
                  >
                    {busy ? "Creating draft…" : "Create draft"}
                  </button>
                </div>
              </>
            )}
          </>
        )
      )}
    </dialog>
  );
}

// Show the original quantity beside any monthly conversion or unresolved time period.
function volumeNote(row: ExtractedRow, entered: string) {
  if (row.requests === null || row.period === "month") {
    return null;
  }
  const amount = formatCount(row.requests);
  if (row.period === "unknown") {
    return amount + " requests with no clear period. Enter the monthly total.";
  }
  // A representative month can imply a different yearly total. Show the consequence before
  // confirmation and keep the approximation out of the editable whole-number field.
  const average = monthlyAverage(row);
  if (average !== null && !Number.isInteger(average)) {
    const monthly = readCount(entered);
    const implication =
      monthly !== undefined && Number.isSafeInteger(monthly) && monthly <= 1_000_000_000
        ? "This choice projects " + formatCount(monthly * 12) + " requests per year."
        : "Annual estimates repeat your monthly count 12 times.";
    return (
      amount +
      (row.requests === 1 ? " request" : " requests") +
      " per " +
      row.period +
      " works out to about " +
      average.toLocaleString("en-US", { maximumFractionDigits: 3 }) +
      " per month. Enter a whole number for a representative month. " +
      implication
    );
  }
  const basis = { week: "52 weeks", day: "365 days", year: "one year" };
  return (
    amount + " per " + row.period + " averaged over 12 months using " + basis[row.period] + "."
  );
}

// Describe the exact merge behavior implemented by the editor before changing any rows.
function confirmationNote(
  count: number,
  personalCount: number,
  replace: boolean,
  overflow: boolean,
) {
  if (overflow) {
    return "Adding would exceed 30 workloads. Replace existing workloads or cancel and free up space.";
  }
  if (replace) {
    return personalCount === 0
      ? "Confirmation will replace the sample workloads with your draft."
      : "Confirmation will remove your existing workloads.";
  }
  if (personalCount > 0 && personalCount < count) {
    return "Confirmation will keep your work and replace only untouched samples.";
  }
  return "Confirmation will add the draft to your existing workloads.";
}

// Each row must pass manual validation before advancing. No cost engine runs on these drafts.
function Review({
  apply,
  count,
  personalCount,
  text,
  result,
  tryGuide,
}: Props & { text: string; result: Result; tryGuide: () => void }) {
  const [rows, setRows] = useState<Draft[]>(() => {
    const app = suggestedApplication(text);
    // A single editor mention cannot establish which of several workloads uses it.
    const application = result.draft.rows.length > 1 && app !== "Direct API" ? "Other app" : app;
    return result.draft.rows.map((row) => ({ ...reviewDraft(row), application }));
  });
  const [index, select] = useState(0);
  // Preselect full replacement only when every existing row is an untouched example.
  const [replace, setReplace] = useState(count > 0 && personalCount === 0);
  const title = useRef<HTMLHeadingElement>(null);

  const source = result.draft.rows[index]!;
  const row = rows[index]!;
  const note = volumeNote(source, row.monthlyRequests);
  const { errors, valid } = validate(rows);
  const last = index === rows.length - 1;
  const overflow = !replace && (personalCount || count) + rows.length > 30;

  useEffect(() => {
    // Announce the next row and reset the scroll position on small screens.
    title.current?.focus({ preventScroll: true });
    title.current?.closest("dialog")?.scrollTo(0, 0);
  }, [index]);

  return (
    <>
      <h3 ref={title} tabIndex={-1}>
        Workload {index + 1} of {rows.length}
        {result.reused && " · Reused in this tab"}
      </h3>
      <p>
        Check estimated values and fill in blank fields. Advanced options start with the manual
        defaults.
      </p>
      <details className="mt-3">
        <summary>Original description</summary>
        <p className="whitespace-pre-wrap">{text}</p>
      </details>
      {rows.length === 1 &&
        (source.inputTokens === null ||
          source.outputTokens === null ||
          source.requests === null) && (
          <button className="mt-2" onClick={tryGuide}>
            Estimate from the original description instead
          </button>
        )}
      {/* Unrecognized model phrases and ambiguous periods are hints, never billing inputs. */}
      {source.modelMention && !source.model && (
        <p>“{source.modelMention}” needs an exact provider and model.</p>
      )}
      {note && <p>{note}</p>}
      <WorkloadFields
        key={index}
        row={row}
        review={source}
        errors={errors[index]!}
        update={(next) => setRows(rows.map((item, i) => (i === index ? next : item)))}
      />
      {/* Explain which rows will be counted before the visitor confirms the draft. */}
      {last && count > 0 && (
        <div className="intake-target">
          <label className="toggle">
            <input
              type="checkbox"
              checked={replace}
              onChange={(event) => setReplace(event.target.checked)}
            />
            Replace {count} existing workload{count === 1 ? "" : "s"}
          </label>
          <p>{confirmationNote(count, personalCount, replace, overflow)} </p>
        </div>
      )}
      <div className="intake-actions">
        {index > 0 && <button onClick={() => select(index - 1)}>Previous</button>}
        {last ? (
          <button
            className="primary"
            disabled={!valid || overflow}
            onClick={() => apply(rows, replace)}
          >
            Confirm and calculate
          </button>
        ) : (
          <button
            className="primary"
            disabled={Object.keys(errors[index]!).length > 0}
            onClick={() => select(index + 1)}
          >
            Next workload <ArrowRight size={16} />
          </button>
        )}
      </div>
    </>
  );
}
