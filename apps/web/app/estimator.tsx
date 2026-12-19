"use client";

import { useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { estimateMonthlyCost, price, workloadSchema } from "@infarence/engine";
import { displayBill, formatCount, readCount } from "./display";

const example = { monthlyRequests: "100,000", inputTokens: "1,200", outputTokens: "300" };
type Field = keyof typeof example;
const labels = {
  monthlyRequests: "Monthly requests",
  inputTokens: "Input tokens",
  outputTokens: "Output tokens",
};

export default function Estimator() {
  const [values, setValues] = useState(example);
  const isExample = (Object.keys(example) as Field[]).every(
    (key) => readCount(example[key]) === readCount(values[key]),
  );
  const parsed = workloadSchema.safeParse({
    provider: price.provider,
    model: price.model,
    monthlyRequests: readCount(values.monthlyRequests),
    inputTokens: readCount(values.inputTokens),
    outputTokens: readCount(values.outputTokens),
  });
  const bill = parsed.success ? estimateMonthlyCost(parsed.data, price) : null;

  function field(key: Field) {
    const issue = parsed.error?.issues.find((item) => item.path[0] === key);
    const error = values[key].trim() ? issue?.message : "Enter a value.";
    const update = (value: string) => setValues({ ...values, [key]: value });
    return (
      <div className="min-w-0">
        <label htmlFor={key}>{labels[key]}</label>
        <div className="control">
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            id={key}
            value={values[key]}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? key + "-error" : undefined}
            onFocus={(event) => {
              const count = readCount(values[key]);
              if (Number.isSafeInteger(count)) {
                update(String(count));
                const input = event.currentTarget;
                queueMicrotask(() => {
                  if (document.activeElement === input) input.select();
                });
              }
            }}
            onBlur={() => {
              const count = readCount(values[key]);
              if (count !== undefined && Number.isSafeInteger(count)) update(formatCount(count));
            }}
            onChange={(event) => update(event.target.value)}
          />
          <span>{key === "monthlyRequests" ? "requests" : "tokens"}</span>
        </div>
        {error && (
          <p id={key + "-error"} className="error">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="cards grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.12fr_1fr]">
      <section className="panel editor" aria-labelledby="workload">
        <div className="flex items-center justify-between">
          <h2 id="workload">
            <SlidersHorizontal size={20} />
            Workload
          </h2>
          <button className="reset" onClick={() => setValues(example)}>
            <RotateCcw size={15} /> Reset example
          </button>
        </div>
        <div className="mt-6">
          <p className="label">Provider &amp; model</p>
          <div className="model flex items-center gap-3">
            <Boxes size={21} aria-hidden="true" />
            {price.provider} <span className="h-4 w-px bg-slate-300" /> {price.name}
          </div>
        </div>
        <div className="mt-5">
          {field("monthlyRequests")}
          <div className="presets flex gap-2" aria-label="Request presets" role="group">
            {[10_000, 100_000, 1_000_000, 10_000_000].map((count) => (
              <button
                key={count}
                aria-pressed={readCount(values.monthlyRequests) === count}
                aria-label={formatCount(count) + " requests"}
                onClick={() => setValues({ ...values, monthlyRequests: formatCount(count) })}
              >
                {count >= 1_000_000 ? count / 1_000_000 + "M" : count / 1_000 + "K"}
              </button>
            ))}
          </div>
        </div>
        <fieldset className="mt-6 min-w-0">
          <legend>Average tokens per request</legend>
          <div className="grid grid-cols-2 gap-4">
            {field("inputTokens")}
            {field("outputTokens")}
          </div>
        </fieldset>
        <p className="hint">
          Input is what you send. Output includes the reply and any billed reasoning tokens.
        </p>
      </section>
      <Estimate bill={bill} isExample={isExample} />
    </div>
  );
}

function Estimate({
  bill,
  isExample,
}: {
  bill: ReturnType<typeof estimateMonthlyCost> | null;
  isExample: boolean;
}) {
  const amounts = bill && displayBill(bill);
  const share = bill?.totalNanoUsd
    ? (Number(bill.input.nanoUsd) / Number(bill.totalNanoUsd)) * 100
    : 0;
  return (
    <section className="panel estimate" aria-labelledby="cost">
      <div className="flex items-center justify-between gap-2">
        <h2 id="cost">Estimated monthly cost</h2>
        <span className="tag">
          <Activity size={14} />
          {isExample ? "Example" : "Custom"}
        </span>
      </div>
      <div role="status" aria-atomic="true" className="total">
        {amounts ? (
          <>
            <span className="sr-only">Estimated monthly cost </span>
            <strong className={amounts.monthly.length > 10 ? "long" : ""}>
              {amounts.monthly}
            </strong>{" "}
            USD
          </>
        ) : (
          <p>Check your workload to see the estimate.</p>
        )}
      </div>
      <div className="bar flex overflow-hidden" aria-hidden="true">
        {!!bill?.totalNanoUsd && (
          <>
            <div className="input-color" style={{ width: share + "%" }} />
            <div className="output-color grow" />
          </>
        )}
      </div>
      {(["input", "output"] as const).map((side) => {
        const isInput = side === "input";
        const Icon = isInput ? ArrowDownLeft : ArrowUpRight;
        const rate = isInput ? price.inputMilliUsd : price.outputMilliUsd;
        return (
          <div key={side} className="line">
            <div className="flex items-center gap-2">
              <span className={side + "-color"}>
                <Icon size={16} strokeWidth={2.5} />
              </span>
              {isInput ? "Input" : "Output"} tokens
            </div>
            <strong>{amounts?.[side] ?? "—"}</strong>
            <p>
              {bill ? formatCount(bill[side].tokens) : "—"} × ${(rate / 1000).toFixed(2)} / 1M
            </p>
          </div>
        );
      })}
      <div className="annual flex flex-wrap items-center justify-between gap-2">
        Annual estimate <strong>{amounts?.annual ?? "—"}</strong>
      </div>
      <p className="hint">
        Standard text rates. Excludes caching, batch discounts, tool charges and regional fees.
      </p>
    </section>
  );
}
