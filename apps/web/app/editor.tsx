// Manages row selection, duplication, deletion and merging confirmed AI drafts.

import { ChevronDown, Copy, Plus, RotateCcw, Trash2 } from "lucide-react";
import { defaults, resolveModel, sample, type Row } from "@infarence/engine";
import { draft, examples, type Draft } from "./drafts";
import Intake from "./intake";
import { clearIntake } from "./intake-client";
import WorkloadFields from "./workload-fields";

type Errors = Partial<Record<keyof Row, string>>;
type Props = {
  rows: Draft[];
  errors: Errors[];
  active: number;
  select: (index: number) => void;
  saveLocalDrafts: (rows: Draft[]) => void;
};

// Keep one compact editing surface visible. All other rows retain their state and validation flags.
export default function Editor({ rows, errors, active, select, saveLocalDrafts }: Props) {
  const personal = rows.filter((row) => !row.example);
  const example = rows.length === sample.length && !personal.length;

  // Patch only the active row and keep all other user edits intact.
  function replaceRow(index: number, row: Draft) {
    saveLocalDrafts(rows.map((old, i) => (i === index ? { ...row, example: false } : old)));
  }

  // New rows start with blank volumes so an example cannot silently inflate the user's bill.
  function addRow(source?: Draft) {
    const next = source
      ? { ...source, example: false, name: source.name.slice(0, 53) + " copy" }
      : {
          ...draft(defaults),
          name: "Workload " + (rows.length + 1),
          monthlyRequests: "",
          inputTokens: "",
          outputTokens: "",
        };
    saveLocalDrafts([...rows, next]);
    select(rows.length);
    // New rows open above the Add button, often outside the phone viewport.
    requestAnimationFrame(() => document.getElementById("name")?.focus());
  }

  // Preserve the active row when deleting an earlier sibling. Deleting the active
  // row selects its successor, or the last remaining row when there is no successor.
  function removeRow(index: number) {
    const remaining = rows.filter((_, rowIndex) => rowIndex !== index);
    saveLocalDrafts(remaining);

    if (active === index) {
      select(Math.min(index, remaining.length - 1));
    } else if (active > index) {
      select(active - 1);
    } else {
      select(active);
    }
  }

  // When all rows are samples the user can opt to retain them. In a mixed list,
  // preserve just their own rows unless they explicitly chose full replacement.
  function applyReviewedDrafts(added: Draft[], replaceAll: boolean) {
    const existing = personal.length ? personal : rows;
    const kept = replaceAll ? [] : existing;
    saveLocalDrafts([...kept, ...added]);
    select(kept.length);
  }

  // Confirm bulk replacement to protect unsaved drafts. A reset removes all local entries.
  function resetRows(loadSample: boolean) {
    const question = loadSample
      ? "Replace all workloads with the sample?"
      : "Clear all workloads on this device?";
    if (rows.length && !window.confirm(question)) {
      return;
    }

    clearIntake();
    saveLocalDrafts(loadSample ? examples() : []);
    select(loadSample ? 1 : 0);
  }

  return (
    <section id="workloads" tabIndex={-1} className="panel editor" aria-label="Workloads">
      {/* Row actions never submit a draft or send a provider request. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>
          Workloads <span className="count">{rows.length}</span>
        </h2>
        <div className="flex gap-4">
          {example ? (
            <span className="chip">Sample</span>
          ) : (
            <button onClick={() => resetRows(true)}>Load sample</button>
          )}
          <button onClick={() => resetRows(false)}>
            <RotateCcw size={14} />
            Reset
          </button>
        </div>
      </div>
      {/* Only confirmed drafts displace examples. Edits and duplicates survive by default. */}
      <Intake count={rows.length} personalCount={personal.length} apply={applyReviewedDrafts} />
      {!rows.length && (
        <p className="hint">Add a workload or load the support and ticket tagging sample.</p>
      )}
      {rows.map((row, index) => {
        const open = index === active;
        const issues = errors[index]!;
        const invalid = Object.keys(issues).length > 0;
        const name = row.name || "Workload " + (index + 1);
        return (
          <div className="work" key={index}>
            {/* Show a short summary and surface errors even for collapsed rows. */}
            <div className="flex items-center gap-1">
              <button
                className="row-title"
                aria-expanded={open}
                onClick={() => select(open ? -1 : index)}
              >
                <ChevronDown size={17} className={open ? "rotate-180" : ""} />
                <span>
                  {name}
                  <small className={invalid ? "error" : ""}>
                    {invalid
                      ? "Check fields"
                      : (resolveModel(row.provider, row.model)?.name ?? "Unknown model") +
                        " · " +
                        row.monthlyRequests +
                        " requests"}
                  </small>
                </span>
              </button>
              <button
                className="icon"
                title="Duplicate"
                disabled={rows.length >= 30}
                aria-label={"Duplicate " + name}
                onClick={() => addRow(row)}
              >
                <Copy size={16} />
              </button>
              <button
                className="icon"
                title="Remove"
                aria-label={"Remove " + name}
                onClick={() => removeRow(index)}
              >
                <Trash2 size={16} />
              </button>
            </div>
            {open && (
              <WorkloadFields
                row={row}
                errors={issues}
                update={(next) => replaceRow(index, next)}
              />
            )}
          </div>
        );
      })}
      <button className="add" disabled={rows.length >= 30} onClick={() => addRow()}>
        <Plus size={16} />
        {rows.length >= 30 ? "30 workload limit" : "Add workload"}
      </button>
    </section>
  );
}
