import { ChevronDown, Copy, Plus, RotateCcw, Trash2 } from "lucide-react";
import {
  defaults,
  flashAliases,
  models,
  preferences,
  resolveModel,
  sample,
  tasks,
  type ExtractedRow,
  type Row,
} from "@infarence/engine";
import { draft, examples, type Draft } from "./drafts";
import { formatCount, readCount } from "./display";

import Intake from "./intake";
import { clearIntake, reviewDraft } from "./intake-client";

type Errors = Partial<Record<keyof Row, string>>;
type Props = {
  rows: Draft[];
  errors: Errors[];
  active: number;
  select: (index: number) => void;
  save: (rows: Draft[]) => void;
};
const providers = Array.from(new Set(models.map((m) => m.provider)));

// Keep one compact editing surface visible. All other rows retain their state and validation flags.
export default function Editor({ rows, errors, active, select, save }: Props) {
  const personal = rows.filter((row) => !row.example);
  const example = rows.length === sample.length && !personal.length;

  // Patch only the active row and keep all other user edits intact.
  function replace(index: number, row: Draft) {
    save(rows.map((old, i) => (i === index ? { ...row, example: false } : old)));
  }

  // New rows start with blank volumes so an example cannot silently inflate the user's bill.
  function add(source?: Draft) {
    const next = source
      ? { ...source, example: false, name: source.name.slice(0, 53) + " copy" }
      : {
          ...draft(defaults),
          name: "Workload " + (rows.length + 1),
          monthlyRequests: "",
          inputTokens: "",
          outputTokens: "",
        };
    save([...rows, next]);
    select(rows.length);
  }

  // Confirm bulk replacement to protect unsaved drafts. A reset removes all local entries.
  function reset(loadSample: boolean) {
    if (
      rows.length &&
      !window.confirm(
        loadSample
          ? "Replace all workloads with the sample?"
          : "Clear all workloads on this device?",
      )
    ) {
      return;
    }
    clearIntake();
    save(loadSample ? examples() : []);
    select(loadSample ? 1 : 0);
  }

  return (
    <section id="workloads" className="panel editor" aria-label="Workloads">
      {/* Row actions never submit a draft or send a provider request. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>
          Workloads <span className="count">{rows.length}</span>
        </h2>
        <div className="flex gap-4">
          {example ? (
            <span className="chip">Sample</span>
          ) : (
            <button onClick={() => reset(true)}>Load sample</button>
          )}
          <button onClick={() => reset(false)}>
            <RotateCcw size={14} />
            Reset
          </button>
        </div>
      </div>
      {/* Only confirmed drafts displace examples. Edits and duplicates survive by default. */}
      <Intake
        count={rows.length}
        personalCount={personal.length}
        Fields={Fields}
        apply={(added, replaceAll) => {
          const kept = replaceAll ? [] : personal.length ? personal : rows;
          save([...kept, ...added]);
          select(kept.length);
        }}
      />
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
                onClick={() => add(row)}
              >
                <Copy size={16} />
              </button>
              <button
                className="icon"
                title="Remove"
                aria-label={"Remove " + name}
                onClick={() => {
                  // Preserve the selected row when deleting an earlier sibling.
                  save(rows.filter((_, i) => i !== index));
                  select(
                    active === index
                      ? Math.min(index, rows.length - 2)
                      : active > index
                        ? active - 1
                        : active,
                  );
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
            {open && <Fields row={row} errors={issues} update={(next) => replace(index, next)} />}
          </div>
        );
      })}
      <button className="add" disabled={rows.length >= 30} onClick={() => add()}>
        <Plus size={16} />
        {rows.length >= 30 ? "30 workload limit" : "Add workload"}
      </button>
    </section>
  );
}

// Keep the selected provider and exact hosted model in sync, including approved aliases.
function Fields({
  row,
  errors,
  update,
  review,
}: {
  review?: ExtractedRow;
  row: Draft;
  errors: Errors;
  update: (row: Draft) => void;
}) {
  const original = review && reviewDraft(review);
  const available = models.filter((m) => m.provider === row.provider);
  const selected = resolveModel(row.provider, row.model);
  const advanced = [
    "currentBatch",
    "currentCache",
    "discount",
    "easy",
    "onlineHit",
    "batchHit",
    "offPeak",
  ] as const;

  // Provider changes must never retain a model from another host.
  function set(key: keyof Row, value: string | boolean) {
    const next = { ...row, [key]: value };
    if (key === "provider") {
      next.model = review ? "" : models.find((m) => m.provider === value)!.id;
    }
    update(next);
  }

  // Use native controls for keyboard and mobile input with field-specific error descriptions.
  function input(key: keyof Row, label: string, options?: readonly string[], percent = false) {
    // Keep review controls separate from their manual counterparts behind the dialog.
    const id = review ? "review-" + key : key;
    const value = String(row[key]);
    const issue = review && !value.trim() ? "Enter a value." : errors[key];
    const estimated =
      review &&
      original?.[key] === value &&
      value &&
      (review.inferred.some(
        (field) => (field === "requests" ? "monthlyRequests" : field) === key,
      ) ||
        (key === "monthlyRequests" && review.period !== "month"));
    const attrs = {
      id,
      "aria-invalid": !!issue,
      "aria-describedby": issue ? id + "-error" : undefined,
    };
    return (
      <div className="min-w-0">
        <label htmlFor={id}>
          {label}
          {estimated && <span className="inferred">Estimated</span>}
        </label>
        {options ? (
          <select {...attrs} value={value} onChange={(e) => set(key, e.target.value)}>
            {review && !value && (
              <option disabled value="">
                Choose…
              </option>
            )}
            {options.map((option) => (
              <option key={option} value={option}>
                {key === "model" && !flashAliases.includes(option)
                  ? (resolveModel(row.provider, option)?.name ?? option)
                  : option}
              </option>
            ))}
          </select>
        ) : (
          <div className="control">
            <input
              {...attrs}
              inputMode={key === "name" ? "text" : "numeric"}
              maxLength={key === "name" ? 60 : 18}
              value={value}
              onChange={(e) => set(key, e.target.value)}
              onFocus={(e) => {
                // Select the raw digits after React removes the grouping separators.
                const field = e.currentTarget;
                if (key === "name") {
                  return;
                }
                const count = readCount(value);
                if (Number.isSafeInteger(count)) {
                  set(key, String(count));
                }
                queueMicrotask(() => {
                  if (document.activeElement === field) {
                    field.select();
                  }
                });
              }}
              onBlur={() => {
                // Regroup only valid counts, leaving malformed entries available for correction.
                const count = readCount(value);
                if (key !== "name" && count !== undefined && Number.isSafeInteger(count)) {
                  set(key, formatCount(count));
                }
              }}
            />
            {percent && <span>%</span>}
          </div>
        )}
        {issue && (
          <p className="error" id={id + "-error"}>
            {value.trim() ? issue : "Enter a value."}
          </p>
        )}
      </div>
    );
  }

  // Boolean switches explicitly distinguish an illustrative pilot from confirmed easy traffic.
  function toggle(key: "currentCache" | "allowSwitch" | "confirmed", label: string) {
    return (
      <div>
        <label className="toggle">
          <input type="checkbox" checked={row[key]} onChange={(e) => set(key, e.target.checked)} />
          {label}
        </label>
        {errors[key] && (
          <p role="alert" className="error">
            {errors[key]}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="fields">
      {/* Identity and task fit determine which models may compete. */}
      {input("name", "Workload name")}
      <div className="pair">
        {input("provider", "Provider", providers)}
        {input("model", "Model", [
          ...available.map((m) => m.id),
          ...(row.provider === "DeepSeek" ? flashAliases : []),
        ])}
      </div>
      <p className="caption">
        {flashAliases.includes(row.model) && row.model + " → "}
        {selected?.id}
        {selected?.provider === "Together AI" &&
          " · Estimates limited to 8,192 output tokens because the host does not list a separate output cap."}
        {row.provider === "DeepSeek" &&
          " · Only two direct models verified. Both legacy Flash names map to Flash 1214. Chat and Reasoner are retired."}
      </p>
      <div className="pair">
        {input("task", "Task", tasks)}
        {input("preference", "Quality floor", preferences)}
      </div>
      {/* Count tokens per request, keeping the monthly billing period separate. */}
      <div className="volume">
        {input("monthlyRequests", "Monthly requests")}
        {input("inputTokens", "Input tokens")}
        {input("outputTokens", "Output tokens")}
      </div>
      <p className="caption">
        Average tokens per request. Include instructions in input and billed reasoning in output.
      </p>
      <div className="pair">
        {input("prefix", "Repeated input", undefined, true)}
        {input("delay", "Can wait 24 hours", undefined, true)}
      </div>
      <p className="caption">
        Repeated input is the shared start of each prompt. Delay applies to requests, including
        existing batches.
      </p>
      {toggle("allowSwitch", "Allow a full model switch")}
      {/* Existing billing and proposed reuse stay editable without cluttering the main form. */}
      <details open={advanced.some((key) => errors[key]) || undefined}>
        <summary>Advanced assumptions</summary>
        <div className="fields">
          <div className="pair">
            {input("currentBatch", "Already batched", undefined, true)}
            {input("discount", "Existing discount", undefined, true)}
          </div>
          {toggle("currentCache", "Already caching eligible prefixes")}
          <div className="pair">
            {input("onlineHit", "Online hit rate", undefined, true)}
            {input("batchHit", "Batch hit rate", undefined, true)}
          </div>
          <p className="caption">
            Enter measured warm hits after expiry. Misses pay write rates. Use zero if unknown.
            These rates also apply to existing caching.
          </p>
          <div className="pair">
            {input("easy", "Easy requests", undefined, true)}
            {input("offPeak", "DeepSeek off-peak", undefined, true)}
          </div>
          {toggle("confirmed", "Include this easy share in the estimate")}
          <p className="caption">
            The 30% pilot leaves most requests on your original model. Set zero to disable or use a
            full switch for 100%. Off-peak only affects direct DeepSeek rates.
          </p>
        </div>
      </details>
    </div>
  );
}
