// Owns browser drafts and live pricing. Shared copies stay isolated from local storage.

"use client";

import { useEffect, useState } from "react";
import { optimize } from "@infarence/engine";
import Share from "./share";
import Editor from "./editor";
import { examples, restore, storageKey, validate, type Draft } from "./drafts";
import { Summary } from "./summary";
import Breakdown from "./breakdown";

// Use a deterministic sample for server rendering. Restore local edits only after hydration.
export default function Estimator({ copy }: { copy?: Draft[] }) {
  const [rows, setRows] = useState(() => copy ?? examples());
  const [active, select] = useState(copy ? 0 : 1);
  const [warning, setWarning] = useState("");
  const [ready, setReady] = useState(!!copy);

  useEffect(() => {
    // A shared-report copy is isolated from the main editor and never overwrites local work.
    if (copy) {
      return;
    }

    // Avoid writing the sample over stored drafts during an initial render or Strict Mode replay.
    queueMicrotask(() => {
      try {
        // Restore the last saved workloads. If the data is corrupt, show the sample and warn the user.
        const raw = localStorage.getItem(storageKey);
        if (raw !== null) {
          const saved = restore(raw);
          setRows(saved);
          select(0);
        }
      } catch {
        setWarning("Saved inputs could not be read. Showing the sample.");
      }
      setReady(true);
    });
  }, [copy]);

  // Storage failures leave the in-memory form usable. Reset removes the persisted user data.
  function saveLocalDrafts(next: Draft[]) {
    setRows(next);
    if (copy) {
      return;
    }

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
  const { valid, errors } = validate(rows);
  const report = valid ? optimize(valid) : null;

  // Reopen the matching editor and wait for its input to mount before restoring focus.
  function editFromBreakdown(index: number) {
    select(index);
    requestAnimationFrame(() => document.getElementById("name")?.focus());
  }

  if (!ready) {
    return <p role="status">Loading workloads…</p>;
  }
  return (
    <>
      {warning && <p role="alert">{warning}</p>}
      <div className="cards grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.14fr_1fr]">
        <Editor
          rows={rows}
          active={active}
          select={select}
          saveLocalDrafts={saveLocalDrafts}
          errors={errors}
        />
        {report ? (
          <Summary report={report}>
            {/* Changing an input resets the public link. Only Share can persist a snapshot. */}
            <Share
              key={JSON.stringify(valid)}
              rows={valid}
              action={report.summary?.action ?? "report"}
            />
          </Summary>
        ) : (
          <div className="panel editor" role="status">
            <h2>Monthly estimate</h2>
            <p className="hint">
              {rows.length
                ? "Check the highlighted fields to price every workload."
                : "Add your first workload to estimate your bill."}
            </p>
          </div>
        )}
      </div>
      {/* Return directly to the selected row for keyboard and pointer users. */}
      {report && <Breakdown report={report} edit={editFromBreakdown} />}
    </>
  );
}
