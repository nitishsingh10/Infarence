// The guide keeps one routine private until the visitor chooses to add a usage
// scenario. Only ordinary validated rows can cross into the precise calculator.

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  applications,
  applicationSupport,
  type Application,
  estimateGuided,
  guidedSchema,
  models,
  type ExtractedRow,
  type GuidedUsage,
} from "@infarence/engine";
import { draft, type Draft } from "./drafts";
import { money } from "./amounts";
import { useCurrency } from "./currency";
import { formatCount, readCount } from "./display";
import { profiles, suggestUsage, type Profile } from "./usage-profiles";

type Props = {
  text: string;
  source?: ExtractedRow;
  personalCount: number;
  count: number;
  back: () => void;
  apply: (rows: Draft[], replace: boolean) => void;
};

// A blank model and an explicitly selected example have different meanings. The
// example is always named and never described as the visitor's actual provider.
const exampleId = "gemini-4-hydrogen";

export default function GuidedEstimate(props: Props) {
  const [initial] = useState(() => suggestUsage(props.text, props.source));
  const [profile, setProfile] = useState<Profile>(initial.profile);
  const [chosen, setChosen] = useState(initial.suggested);
  const [application, setApplication] = useState(initial.application);
  const [modelId, setModelId] = useState(initial.model?.id ?? "");
  const [hours, setHours] = useState(initial.hours === null ? "" : initial.hours || "1");
  const [units, setUnits] = useState(initial.units);
  const [people, setPeople] = useState(initial.audience);
  const [byPerson, setByPerson] = useState(initial.byPerson);
  const [calls, setCalls] = useState<string | null>(null);
  const [basis, setBasis] = useState(initial.tokenBasis);
  const [total, setTotal] = useState<string | null>(
    initial.confirmTokens ? "" : initial.total || null,
  );
  const [expanded, setExpanded] = useState(initial.confirmTokens);
  const [share, setShare] = useState("80");
  const [confirmed, setConfirmed] = useState<GuidedUsage | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // A dialog can be scrolled well past the next step's heading on a phone.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("dialog")?.scrollTo(0, 0);
  }, [confirmed]);

  const { unit } = profile;
  const session = unit === "session";
  const example = modelId === "example";
  const model = models.find((item) => item.id === (example ? exampleId : modelId));
  const access = model && applicationSupport(application, model.id);
  const duration = session ? Number(hours) : 1;
  const validDuration =
    !session || (/^\d+(\.\d{1,6})?$/.test(hours) && duration >= 0.01 && duration <= 24);
  // Recover exact minute boundaries before rounding calls up. For instance,
  // a third of an hour at 15 calls/hour is five calls, even with decimal input.
  const seconds = Math.round(duration * 3600);
  const suggestedCalls = validDuration ? Math.ceil((seconds * profile.calls) / 3600) : 0;
  const callsPerUnit = calls === null ? suggestedCalls : readCount(calls);
  const suggestedTokens = (callsPerUnit || 0) * profile.tokens;
  const tokenUnit = basis === "unit" ? unit : basis;
  const tokensPerUnit = total === null ? suggestedTokens : readCount(total);
  // A user count describes the audience, never the number of interactions. Ask
  // for an explicit per-person frequency before deriving a monthly workload.
  const interactive = unit === "chat" || unit === "question";
  const perPerson = interactive && byPerson;
  const audience = perPerson ? readCount(people) : 1;
  const quantity = readCount(units);
  const monthly =
    audience === undefined || quantity === undefined ? undefined : audience * quantity;
  const validation = guidedSchema.safeParse({
    provider: model?.provider ?? "",
    model: model?.id ?? "",
    task: profile.task,
    unitsPerMonth: monthly,
    callsPerUnit,
    tokenBasis: basis,
    tokensPerUnit,
    inputPercent: readCount(share),
  });
  const errors = validation.error?.issues;

  // When changing activity, avoid carrying a chat count into a document estimate.
  // Keep an explicit session total across coding presets, even if the pace changes.
  function selectProfile(next: Profile) {
    if (next.unit !== unit) {
      setByPerson(next.unit === initial.profile.unit ? initial.byPerson : !!initial.audience);
      setBasis(next.unit === initial.profile.unit ? initial.tokenBasis : "unit");
      setUnits(next.unit === initial.profile.unit ? initial.units : "");
      setTotal(
        next.unit === initial.profile.unit && (initial.confirmTokens || initial.total)
          ? initial.total
          : null,
      );
    }
    setCalls(null);
    setChosen(true);
    setProfile(next);
  }

  // Use text inputs for grouped integers. Zero, malformed values and an empty
  // field all stay editable until they satisfy the same engine bounds.
  function field(
    key: keyof GuidedUsage,
    label: string,
    value: string,
    update: (value: string) => void,
  ) {
    const error = errors?.find((issue) => issue.path[0] === key);
    return (
      <div>
        <label htmlFor={"guided-" + key}>{label}</label>
        <div className="control">
          <input
            id={"guided-" + key}
            inputMode="numeric"
            value={value}
            maxLength={16}
            aria-invalid={!!error && !!value}
            onChange={(event) => update(event.target.value)}
          />
        </div>
        {error && value && <p className="error">{error.message}</p>}
      </div>
    );
  }

  if (confirmed) {
    return (
      <>
        <h3 ref={heading} tabIndex={-1}>
          Your cost range
        </h3>
        <Scenarios
          {...props}
          usage={confirmed}
          profile={profile}
          example={example}
          application={application}
          customTotal={total !== null}
          back={() => setConfirmed(null)}
        />
      </>
    );
  }

  return (
    <>
      <h3 ref={heading} tabIndex={-1}>
        Review your routine
      </h3>
      <p>
        Check each suggestion before calculating. The examples are editable and use no account data.
      </p>
      {props.text && (
        <details className="mt-3">
          <summary>Original description</summary>
          <p className="whitespace-pre-wrap">{props.text}</p>
        </details>
      )}
      <div className="fields">
        <div>
          <label htmlFor="guided-profile">What do you usually do?</label>
          <select
            id="guided-profile"
            value={chosen ? profile.title : ""}
            onChange={(event) =>
              selectProfile(profiles.find((item) => item.title === event.target.value)!)
            }
          >
            <option value="" disabled>
              Choose an activity
            </option>
            {profiles.map((item) => (
              <option key={item.title}>{item.title}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="guided-app">Application</label>
          <select
            id="guided-app"
            value={application}
            onChange={(event) => setApplication(event.target.value as Application)}
          >
            {applications.map((app) => (
              <option key={app}>{app}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="guided-model">Which model should we price?</label>
          <select
            id="guided-model"
            value={modelId}
            onChange={(event) => setModelId(event.target.value)}
          >
            <option value="" disabled>
              Select a provider and model
            </option>
            <option value="example">I’m not sure · Try Gemini Hydrogen</option>
            {models.map((item) => (
              <option key={item.id} value={item.id}>
                {item.provider} · {item.name}
              </option>
            ))}
          </select>
          <p className="hint mt-1">
            {application !== "Direct API" && access && access.note + " "}
            {initial.googleCloud && "Check the model in your Google Cloud project. "}
            {example
              ? "Gemini Hydrogen is an example. Confirm your real model before budgeting."
              : "We use standard global API prices. Subscriptions, credits and tool fees are excluded."}
          </p>
        </div>
        {chosen && (
          <>
            {interactive && (
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={byPerson}
                  onChange={(event) => {
                    setByPerson(event.target.checked);
                    setUnits("");
                  }}
                />
                Estimate from the number of people
              </label>
            )}
            <div className="pair">
              {perPerson && (
                <div>
                  <label htmlFor="guided-people">Active people</label>
                  <div className="control">
                    <input
                      id="guided-people"
                      inputMode="numeric"
                      value={people}
                      maxLength={13}
                      onChange={(event) => setPeople(event.target.value)}
                    />
                  </div>
                  {people && !audience && <p className="error">Enter a positive whole number.</p>}
                </div>
              )}
              {session && (
                <div>
                  <label htmlFor="guided-hours">Hours per session</label>
                  <div className="control">
                    <input
                      id="guided-hours"
                      inputMode="decimal"
                      value={hours}
                      maxLength={9}
                      aria-invalid={!validDuration}
                      onChange={(event) => {
                        setHours(event.target.value);
                        setCalls(null);
                      }}
                    />
                  </div>
                  {!validDuration && <p className="error">Enter 0.01 to 24 hours.</p>}
                </div>
              )}
              {field(
                "unitsPerMonth",
                unit[0]!.toUpperCase() +
                  unit.slice(1) +
                  (perPerson ? "s per person per month" : "s per month"),
                units,
                setUnits,
              )}
            </div>
            {session && (
              <div className="routine-presets" aria-label="Frequency examples">
                {[
                  [4, "Occasionally"],
                  [22, "Weekdays"],
                  [30, "Every day"],
                ].map(([number, label]) => (
                  <button
                    key={number}
                    aria-pressed={units === String(number)}
                    onClick={() => setUnits(String(number))}
                  >
                    {label} · {number}
                  </button>
                ))}
              </div>
            )}
            {perPerson && !!monthly && Number.isSafeInteger(monthly) && (
              <p className="hint">
                {formatCount(monthly)} {unit}
                {monthly === 1 ? "" : "s"} per month across all users.
              </p>
            )}
            {unit === initial.profile.unit &&
              initial.note &&
              units === initial.units &&
              (!interactive || initial.byPerson === byPerson) && (
                <p className="hint">{initial.note}</p>
              )}
            <div className="guide-assumptions">
              <strong>Estimated usage per {unit}</strong>
              <p>
                {calls === null &&
                  session &&
                  profile.calls + " API calls per hour, rounded up to whole calls. "}
                {formatCount(callsPerUnit || 0)} {callsPerUnit === 1 ? "call" : "calls"} ·{" "}
                {formatCount(tokensPerUnit || 0)} combined tokens per {tokenUnit} · {share || "0"}%
                input
              </p>
              <details
                className="mt-3"
                onToggle={(event) => setExpanded(event.currentTarget.open)}
                open={
                  expanded ||
                  !!errors?.some((issue) =>
                    ["callsPerUnit", "tokensPerUnit", "inputPercent"].includes(
                      String(issue.path[0]),
                    ),
                  )
                }
              >
                <summary>Adjust usage assumptions</summary>
                <p className="mt-1">
                  One action can make several API calls. This example starts at{" "}
                  {formatCount(profile.tokens)} tokens per call including context and reasoning. For
                  a closer estimate, use the total for one {unit} from your API logs.
                </p>
                <p className="hint mt-2">
                  For scale, Google estimates 100 tokens cover about 60–80 English words. Code and
                  other models vary. The activity examples are illustrative.{" "}
                  <a
                    href="https://ai.google.dev/gemini-api/docs/tokens"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Token guide ↗
                  </a>
                </p>
                <div className="fields">
                  {field(
                    "callsPerUnit",
                    "Calls per " + unit,
                    calls ?? formatCount(suggestedCalls),
                    setCalls,
                  )}
                  <div>
                    <label htmlFor="token-basis">Token count covers</label>
                    <select
                      id="token-basis"
                      value={basis}
                      onChange={(event) => {
                        setBasis(event.target.value as typeof basis);
                        setTotal("");
                      }}
                    >
                      <option value="unit">One {unit}</option>
                      <option value="call">One API call</option>
                      <option value="month">One month</option>
                    </select>
                  </div>
                  {field(
                    "tokensPerUnit",
                    "Combined tokens per " + tokenUnit,
                    total ?? formatCount(suggestedTokens),
                    setTotal,
                  )}
                  {field("inputPercent", "Input share (%)", share, setShare)}
                  <button
                    onClick={() => {
                      setCalls(null);
                      setBasis("unit");
                      setTotal(null);
                      setShare("80");
                    }}
                  >
                    Use activity defaults
                  </button>
                </div>
              </details>
              {total === "" && (
                <p className="error">
                  Confirm what your token count covers and enter the combined total, or use activity
                  defaults.
                </p>
              )}
              {total && (
                <p>
                  Using your combined total per {tokenUnit}.{" "}
                  {basis === "call"
                    ? "Each additional call adds this many tokens."
                    : "Changing calls redistributes these tokens."}
                </p>
              )}
            </div>
          </>
        )}
      </div>
      <div className="intake-actions">
        <button onClick={props.back}>Back</button>
        <button
          className="primary"
          disabled={!chosen || !validation.success || !validDuration}
          onClick={() => {
            if (validation.success) {
              setConfirmed(validation.data);
            }
          }}
        >
          Calculate range <ArrowRight size={16} />
        </button>
      </div>
    </>
  );
}

// Results are isolated from the main estimator. Nothing is persisted on opening,
// calculating, returning to the assumptions or closing the dialog.
function Scenarios({
  usage,
  profile,
  example,
  customTotal,
  application,
  back,
  apply,
  count,
  personalCount,
}: Props & {
  usage: GuidedUsage;
  profile: Profile;
  example: boolean;
  customTotal: boolean;
  application: Application;
}) {
  const { currency } = useCurrency();
  // Changing the selection must change the displayed price, split, row limit
  // and transferred workloads together. Keep the reviewed assumptions fixed.
  const results = useMemo(() => estimateGuided(usage), [usage]);
  const [index, select] = useState(1);
  const selected = results[index]!;
  const label = selected.label.toLowerCase();
  const tokenUnit =
    !usage.tokenBasis || usage.tokenBasis === "unit" ? profile.unit : usage.tokenBasis;
  const model = models.find((item) => item.id === usage.model)!;
  const inputTokens = Math.round((selected.tokens * usage.inputPercent) / 100);
  const overflow = personalCount + selected.rows.length > 30;
  return (
    <>
      <p>
        {application} · {model.provider} · {model.name}
        {example && " (example model)"} · {formatCount(usage.unitsPerMonth)} {profile.unit}
        {usage.unitsPerMonth === 1 ? "" : "s"} per month
      </p>
      <div className="guided-total" aria-live="polite">
        <span>
          {selected.label} scenario · {currency.code} per month
        </span>
        <strong>{money(selected.monthly, 2, currency)}</strong>
        <span>
          {money(selected.perUnit, 2, currency)} per {profile.unit}
        </span>
      </div>
      <table className="guided-range">
        <caption className="sr-only">API costs by scenario in {currency.code}</caption>
        <thead>
          <tr>
            <th>Usage</th>
            <th>Per {profile.unit}</th>
            <th>Monthly</th>
          </tr>
        </thead>
        <tbody>
          {results.map((item, position) => (
            <tr key={item.label} className={position === index ? "selected" : undefined}>
              <th scope="row">
                <label className="scenario-choice">
                  <input
                    type="radio"
                    name="usage-scenario"
                    aria-label={item.label + " scenario"}
                    checked={index === position}
                    onChange={() => select(position)}
                  />
                  {item.label}
                  <small>{formatCount(item.tokens)} tokens</small>
                </label>
              </th>
              <td>{money(item.perUnit, 2, currency)}</td>
              <td>{money(item.monthly, 2, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3">
        <b>{example || !customTotal ? "Rough estimate." : "Based on your token total."}</b> Low and
        high test half and twice the middle token count per {tokenUnit}. Actual costs can fall
        outside this range. Totals use unrounded prices.
      </p>
      <details className="mt-3">
        <summary>How we calculated this</summary>
        <p>
          {formatCount(usage.callsPerUnit)} calls per {profile.unit} ×{" "}
          {formatCount(usage.unitsPerMonth)} per month. {usage.inputPercent}% input and{" "}
          {100 - usage.inputPercent}% output, split as evenly as possible across calls.
        </p>
        <p className="mt-2">
          The {label} scenario uses {formatCount(inputTokens)} input tokens and{" "}
          {formatCount(selected.tokens - inputTokens)} output tokens per {tokenUnit}.
        </p>
        <p className="mt-2">
          Base prices per million tokens are ${model.online.input} input and ${model.online.output}{" "}
          output. We apply applicable long-context rates per call. No caching, batching, discounts,
          subscriptions, taxes or tool fees.
        </p>
        <a href={model.sources[0]} target="_blank" rel="noreferrer">
          Provider documentation ↗
        </a>
      </details>
      <div className="intake-target">
        <p>
          Use the {label} scenario in the precise calculator to refine your numbers and compare
          savings. It starts with Preserve current capability.
          {count > personalCount && " This replaces untouched samples."}
          {personalCount > 0 && " Your own workloads stay."}
          {selected.rows.length > 1 &&
            " We use " +
              selected.rows.length +
              " rows to preserve every token across different call sizes."}
        </p>
        {overflow && (
          <p className="error">Adding these rows would exceed 30 workloads. Free up space first.</p>
        )}
      </div>
      <div className="intake-actions">
        <button onClick={back}>Edit assumptions</button>
        <button
          className="primary"
          disabled={overflow}
          onClick={() =>
            apply(
              selected.rows.map((row) =>
                draft({
                  ...row,
                  application,
                  name: example ? "Example model · " + row.name : row.name,
                }),
              ),
              personalCount === 0,
            )
          }
        >
          Use {label} scenario
        </button>
      </div>
    </>
  );
}
