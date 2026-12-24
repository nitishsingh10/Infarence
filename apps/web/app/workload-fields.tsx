// Renders the same workload controls for manual editing and review of AI estimates.

import { useState } from "react";
import {
  applications,
  applicationSupport,
  balancedDrop,
  strategies,
  trafficPatterns,
  suggestCacheHitRate,
  flashAliases,
  models,
  preferences,
  resolveModel,
  tasks,
  type ExtractedRow,
  type Row,
  type TrafficPattern,
} from "@infarence/engine";
import type { Draft } from "./drafts";
import { formatCount, readCount } from "./display";
import { reviewDraft } from "./intake-client";

type Errors = Partial<Record<keyof Row, string>>;

const providers = Array.from(new Set(models.map((model) => model.provider)));

// Keep the selected provider and exact hosted model in sync, including approved aliases.
export default function WorkloadFields({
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
  // Display ungrouped digits on focus without converting an untouched sample into a saved edit.
  const [focusedNumber, setFocusedNumber] = useState<keyof Row | null>(null);
  const original = review && reviewDraft(review);
  const available = models.filter((model) => model.provider === row.provider);
  const selected = resolveModel(row.provider, row.model);
  const access = selected && applicationSupport(row.application as Row["application"], selected.id);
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
  function updateField(key: keyof Row, value: string | boolean) {
    const next = { ...row, [key]: value };
    if (key === "provider") {
      next.model = review ? "" : models.find((model) => model.provider === value)!.id;
    }
    update(next);
  }

  // An estimated badge applies only while the review still displays the inferred value.
  // Monthly averages also need a badge when the source used a different billing period.
  function isEstimated(key: keyof Row, value: string) {
    if (!review || !value || original?.[key] !== value) {
      return false;
    }
    if (key === "monthlyRequests" && review.period !== "month") {
      return true;
    }

    return review.inferred.some((field) => {
      const editorKey = field === "requests" ? "monthlyRequests" : field;
      return editorKey === key;
    });
  }

  // Focus strips grouping for editing, then selects the text after React updates the DOM.
  function focusNumber(key: keyof Row, value: string, field: HTMLInputElement) {
    if (key === "name") {
      return;
    }

    const count = readCount(value);
    if (Number.isSafeInteger(count)) {
      setFocusedNumber(key);
    }
    queueMicrotask(() => {
      if (document.activeElement === field) {
        field.select();
      }
    });
  }

  // Leave malformed entries visible so the visitor can correct them.
  function regroupNumber(key: keyof Row, value: string) {
    if (focusedNumber === key) {
      setFocusedNumber(null);
      return;
    }

    const count = readCount(value);
    if (key !== "name" && count !== undefined && Number.isSafeInteger(count)) {
      updateField(key, formatCount(count));
    }
  }

  // Use native controls for keyboard and mobile input with field-specific error descriptions.
  function renderField(
    key: keyof Row,
    label: string,
    options?: readonly string[],
    percent = false,
  ) {
    // Keep review controls separate from their manual counterparts behind the dialog.
    const id = review ? "review-" + key : key;
    const value = String(row[key]);
    const issue = review && !value.trim() ? "Enter a value." : errors[key];
    const estimated = isEstimated(key, value);
    const controlAttributes = {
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
          <select
            {...controlAttributes}
            value={value}
            onChange={(e) => updateField(key, e.target.value)}
          >
            {review && !value && (
              <option disabled value="">
                Choose…
              </option>
            )}
            {options.map((option) => (
              <option key={option} value={option}>
                {key === "model" && !flashAliases.includes(option)
                  ? (resolveModel(row.provider, option)?.name ?? option)
                  : key === "trafficPattern"
                    ? option === "steady"
                      ? "Steady traffic"
                      : "Occasional bursts"
                    : option}
              </option>
            ))}
          </select>
        ) : (
          <div className="control">
            <input
              {...controlAttributes}
              inputMode={key === "name" ? "text" : "numeric"}
              maxLength={key === "name" ? 60 : 18}
              value={focusedNumber === key ? String(readCount(value)) : value}
              onChange={(event) => {
                // Preserve partial edits verbatim until blur, including malformed grouping.
                setFocusedNumber(null);
                updateField(key, event.target.value);
              }}
              onFocus={(event) => focusNumber(key, value, event.currentTarget)}
              onBlur={() => regroupNumber(key, value)}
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
  function renderToggle(key: "currentCache" | "allowSwitch" | "confirmed", label: string) {
    const errorId = (review ? "review-" : "") + key + "-error";
    return (
      <div>
        <label className="toggle">
          <input
            type="checkbox"
            checked={row[key]}
            aria-invalid={!!errors[key]}
            aria-describedby={errors[key] ? errorId : undefined}
            onChange={(e) => updateField(key, e.target.checked)}
          />
          {label}
        </label>
        {errors[key] && (
          <p role="alert" id={errorId} className="error">
            {errors[key]}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="fields">
      {/* Identity and task fit determine which models may compete. */}
      {renderField("name", "Workload name")}
      <div className="pair">
        {renderField("provider", "Provider", providers)}
        {renderField("model", "Model", [
          ...available.map((model) => model.id),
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
        {renderField("task", "Task", tasks)}
        {renderField("preference", "Quality floor", preferences)}
      </div>
      <div className="pair">
        {renderField("strategy", "Optimization strategy", strategies)}
        {renderField("application", "Application", applications)}
      </div>
      <p className="caption">
        {row.strategy === strategies[0] &&
          "Requires the same or higher task tier and avoids tested benchmark drops. Missing scores are labeled Untested instead of blocking."}
        {row.strategy === strategies[1] && (
          <>
            Allow a tested drop of up to {balancedDrop} percentage points or{" "}
            {(balancedDrop / 10).toFixed(2)} points out of 10. Missing scores are labeled Untested.
          </>
        )}
        {row.strategy === strategies[2] &&
          "Lower or unknown benchmark performance is allowed. The quality floor and application restrictions still apply."}{" "}
        {access?.note}
        {row.application !== "Direct API" &&
          " Prices cover API usage only. Verify access and billing in your app."}
      </p>
      {/* Count tokens per request, keeping the monthly billing period separate. */}
      <div className="volume">
        {renderField("monthlyRequests", "Monthly requests")}
        {renderField("inputTokens", "Input tokens")}
        {renderField("outputTokens", "Output tokens")}
      </div>
      <p className="caption">
        Average tokens per request. Include instructions in input and billed reasoning in output.
      </p>
      <div className="pair">
        {renderField("prefix", "Repeated input", undefined, true)}
        {renderField("delay", "Can wait 24 hours", undefined, true)}
      </div>
      <p className="caption">
        Repeated input is the shared start of each prompt. Delay applies to requests, including
        existing batches.
      </p>
      {renderToggle("allowSwitch", "Allow a full model switch")}
      {!row.allowSwitch && (
        <p className="caption">
          Batching and caching still apply. To route part of the work, review Easy requests and
          confirm the share below. The same quality checks apply.
        </p>
      )}
      {/* Existing billing and proposed reuse stay editable without cluttering the main form. */}
      <details open={advanced.some((key) => errors[key]) || undefined}>
        <summary>Advanced assumptions</summary>
        <div className="fields">
          <div className="pair">
            {renderField("currentBatch", "Already batched", undefined, true)}
            {renderField("discount", "Existing discount", undefined, true)}
          </div>
          {renderToggle("currentCache", "Already caching eligible prefixes")}
          {renderField("trafficPattern", "Traffic pattern", trafficPatterns)}
          <div className="pair">
            {renderField("onlineHit", "Online hit rate", undefined, true)}
            {renderField("batchHit", "Batch hit rate", undefined, true)}
          </div>
          {(() => {
            const count = readCount(row.monthlyRequests) ?? 0;
            const pattern = (row.trafficPattern || "steady") as TrafficPattern;
            const suggestedOnline = selected
              ? suggestCacheHitRate(count, selected, false, pattern)
              : 0;
            const suggestedBatch = selected
              ? suggestCacheHitRate(count, selected, true, pattern)
              : 0;
            return (
              <div className="cache-suggestion">
                <p className="caption">
                  {selected?.cache
                    ? `Suggested from ${formatCount(count)} req/mo (${pattern === "burst" ? "occasional bursts" : "steady"}) and ${selected.cache.lifetime} TTL: ~${suggestedOnline}% online` +
                      (selected.cache.batchCompatible ? `, ~${suggestedBatch}% batch.` : ".")
                    : "Enter measured warm hits after expiry. Misses pay write rates. Use zero if unknown."}
                </p>
                {selected?.cache && !review && (
                  <button
                    type="button"
                    className="apply-suggestion"
                    onClick={() =>
                      update({
                        ...row,
                        onlineHit: String(suggestedOnline),
                        batchHit: selected.cache?.batchCompatible
                          ? String(suggestedBatch)
                          : row.batchHit,
                      })
                    }
                  >
                    Apply suggested (~{suggestedOnline}%)
                  </button>
                )}
              </div>
            );
          })()}
          <div className="pair">
            {renderField("easy", "Easy requests", undefined, true)}
            {renderField("offPeak", "DeepSeek off-peak", undefined, true)}
          </div>
          {renderToggle("confirmed", "Include this easy share in the estimate")}
          <p className="caption">
            The default 30% pilot leaves most requests on your original model. Set zero to disable
            or use a full switch for 100%. Off-peak only affects direct DeepSeek rates.
          </p>
        </div>
      </details>
    </div>
  );
}
