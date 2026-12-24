// Owns browser drafts and live pricing. Shared copies stay isolated from local storage.

"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { optimize, sample, type Report } from "@infarence/engine";
import Share from "./share";
import Editor from "./editor";
import {
  examples,
  readMemoryDrafts,
  restore,
  storageKey,
  validate,
  writeMemoryDrafts,
  type Draft,
} from "./drafts";
import { money, precision } from "./amounts";
import { Summary, monthlyChange } from "./summary";
import Breakdown from "./breakdown";
import { useCurrency } from "./currency";

// Render deterministic sample immediately on SSR, then restore local or in-session drafts.
export default function Estimator({ copy }: { copy?: Draft[] }) {
  const [rows, setRows] = useState(() => copy ?? readMemoryDrafts() ?? examples());
  const [active, select] = useState(copy ? 0 : 1);
  const [warning, setWarning] = useState("");
  const [ready, setReady] = useState(true);

  useEffect(() => {
    // A shared-report copy is isolated from the main editor and never overwrites local work.
    if (copy) {
      return;
    }

    // Avoid writing the sample over stored drafts during an initial render or Strict Mode replay.
    queueMicrotask(() => {
      const rawEdit = new URLSearchParams(location.search).get("edit");
      const editParam = rawEdit === null ? -1 : Number(rawEdit);
      let shouldFocus = false;
      try {
        // Restore the last saved workloads. If storage fails, preserve in-session edits first.
        const raw = localStorage.getItem(storageKey);
        if (raw !== null) {
          const saved = restore(raw);
          writeMemoryDrafts(saved);
          setRows(saved);
          const validEdit =
            Number.isInteger(editParam) && editParam >= 0 && editParam < saved.length;
          select(validEdit ? editParam : 0);
          shouldFocus = validEdit;
        } else {
          const mem = readMemoryDrafts();
          if (mem) {
            setRows(mem);
            const validEdit =
              Number.isInteger(editParam) && editParam >= 0 && editParam < mem.length;
            select(validEdit ? editParam : 0);
            shouldFocus = validEdit;
          } else if (Number.isInteger(editParam) && editParam >= 0 && editParam < sample.length) {
            select(editParam);
            shouldFocus = true;
          }
        }
      } catch {
        const mem = readMemoryDrafts();
        if (mem) {
          setRows(mem);
          const validEdit = Number.isInteger(editParam) && editParam >= 0 && editParam < mem.length;
          select(validEdit ? editParam : 0);
          shouldFocus = validEdit;
          setWarning("Device storage unavailable. Changes only last until reload.");
        } else {
          if (Number.isInteger(editParam) && editParam >= 0 && editParam < sample.length) {
            select(editParam);
            shouldFocus = true;
          }
          setWarning("Saved inputs could not be read. Showing the sample.");
        }
      }
      setReady(true);
      if (shouldFocus) {
        requestAnimationFrame(() => {
          if (!document.activeElement || document.activeElement === document.body) {
            document.getElementById("name")?.focus();
          }
        });
      }
    });
  }, [copy]);

  // Storage failures leave the in-memory form and /breakdown route usable. Reset clears both.
  function saveLocalDrafts(next: Draft[]) {
    setRows(next);
    if (copy) {
      return;
    }
    writeMemoryDrafts(next);

    try {
      if (next.length) {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } else {
        localStorage.removeItem(storageKey);
      }
      setWarning("");
    } catch {
      setWarning("Device storage unavailable. Changes only last until reload.");
    }
  }

  // Recompute from validated values. No requests leave the browser and no invalid row is omitted.
  // During hydration the sample may be replaced by a saved draft. Wait for
  // restoration and reuse the result when only the expanded row changes.
  const { valid, errors, report } = useMemo(() => {
    const checked = validate(rows);
    return { ...checked, report: ready && checked.valid ? optimize(checked.valid) : null };
  }, [rows, ready]);

  // A collapsed workload can block the entire estimate. Open its first error before focusing it.
  const firstInvalid = errors.findIndex((issues) => Object.keys(issues).length > 0);

  function reviewErrors() {
    select(firstInvalid);
    requestAnimationFrame(() => {
      const field = document.querySelector<HTMLElement>('#workloads [aria-invalid="true"]');
      field?.closest("details")?.setAttribute("open", "");
      field?.focus();
      field?.scrollIntoView({ block: "center" });
    });
  }

  // Reopen the matching editor and wait for its input to mount before restoring focus.
  function editFromBreakdown(index: number) {
    select(index);
    requestAnimationFrame(() => document.getElementById("name")?.focus());
  }

  if (!ready) {
    return (
      <p className="estimator-loading" role="status">
        Loading workloads…
      </p>
    );
  }
  return (
    <>
      {warning && <p role="alert">{warning}</p>}
      <div className="cards grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.15fr_1fr]">
        <div className="min-w-0">
          {/* Keep the shortcut within the editor so it scrolls away at the full estimate. */}
          {report && <EstimateShortcut report={report} sample={rows.every((row) => row.example)} />}
          {firstInvalid >= 0 && (
            <button className="estimate-shortcut needs-review" onClick={reviewErrors}>
              <span>Estimate paused</span>
              <span>
                Check fields <ArrowDown size={16} />
              </span>
            </button>
          )}
          <Editor
            rows={rows}
            active={active}
            select={select}
            saveLocalDrafts={saveLocalDrafts}
            errors={errors}
          />
        </div>
        {report ? (
          <Summary report={report} breakdownHref={copy ? undefined : "/breakdown"}>
            {/* Changing an input resets the public link. Only Share can persist a snapshot. */}
            <Share
              key={JSON.stringify(valid)}
              rows={valid}
              action={report.summary?.action ?? "report"}
            />
            <a className="back-to-editor" href="#workloads">
              <ArrowUp size={16} /> Edit workloads
            </a>
          </Summary>
        ) : (
          <div className="panel editor" role="status">
            <h2>Monthly estimate</h2>
            <p className="hint">
              {rows.length
                ? "Check the highlighted fields to price every workload."
                : "Add your first workload to estimate your bill."}
            </p>
            {firstInvalid >= 0 && <button onClick={reviewErrors}>Review first error</button>}
          </div>
        )}
      </div>
      {/* Keep the full workload breakdown on /breakdown (inline only when editing a report copy). */}
      {copy && report && <Breakdown report={report} edit={editFromBreakdown} />}
    </>
  );
}

// On narrow screens the full report follows a long editor. When the quality floor rules
// out all plans, only the current bill is known and savings must not be implied.
function EstimateShortcut({ report, sample }: { report: Report; sample: boolean }) {
  const { currency } = useCurrency();
  const digits = precision(report, currency.rate);
  const preview = report.summary
    ? monthlyChange(report.summary, digits, currency)
    : { label: "Current bill", amount: money(report.current, digits, currency), increase: false };

  return (
    <a className="estimate-shortcut" href="#estimate">
      <span>
        {sample && "Sample · "}
        {preview.label}
        <strong className={preview.increase ? "loss" : ""}>{preview.amount}</strong>
      </span>
      <span>
        View estimate <ArrowDown size={16} />
      </span>
    </a>
  );
}
