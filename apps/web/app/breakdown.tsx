// Explains each live recommendation, eligible alternatives and the underlying token charges.

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Pencil } from "lucide-react";
import {
  tiers,
  prefixTokens,
  type Analysis,
  type Group,
  type Report,
  type Plan,
} from "@infarence/engine";
import CapabilityNote from "./capability-note";
import { formatCount } from "./display";
import { money, precision, type CurrencyFormat } from "./amounts";
import { useCurrency } from "./currency";
import {
  OptimizationDiagram,
  RecommendationHeader,
  SuggestedOptionCards,
} from "./optimization-cards";
import { SpotlightCard } from "./reactbits";

// A destination's name always includes its actual host. Route percentages are rounded down to requests.
function planLabel(plan: Plan) {
  const { model, requests } = plan.target;
  const destination = model.provider + " · " + model.name;
  if (plan.kind === "route") {
    return "Route " + formatCount(requests) + " requests to " + destination;
  }
  return (plan.kind === "switch" ? "Switch to " : "Keep ") + destination;
}

// Display a complete group as disjoint token categories. Each rate uses the same million-token unit.
function Arithmetic({
  group,
  digits,
  currency,
}: {
  group: Group;
  digits: number;
  currency: CurrencyFormat;
}) {
  const term = (tokens: number, rate: number) =>
    formatCount(tokens) + " × $" + Number(rate.toFixed(6)) + "/M";
  return (
    <p className="math">
      <b>
        {group.batch ? "Batch" : "Online"} · {formatCount(group.requests)} requests
      </b>
      <span>
        Input {term(group.ordinary, group.inputRate)} · Output{" "}
        {term(group.output, group.outputRate)}
      </span>
      {group.prefix > 0 && (
        <span>
          Writes {term(group.writes, group.writeRate)} · Reads {term(group.reads, group.readRate)} (
          {formatCount(group.hits)} hits)
        </span>
      )}
      {group.offPeakSaving > 0n && (
        <span>Off-peak reduction {money(group.offPeakSaving, digits, currency)}</span>
      )}
      <span>Subtotal {money(group.total, digits, currency)} before negotiated discounts</span>
    </p>
  );
}

// Show applicable limits, rates and evidence rather than a generic savings claim.
function Destination({
  bill,
  digits,
  currency,
}: {
  bill: Analysis["baseline"];
  digits: number;
  currency: CurrencyFormat;
}) {
  const { model } = bill;
  return (
    <div className="destination">
      <b>
        {model.provider} · {model.name}
      </b>{" "}
      <code>{model.id}</code>
      {bill.groups.map((group) => (
        <Arithmetic group={group} digits={digits} currency={currency} key={String(group.batch)} />
      ))}
      {bill.discount > 0 && (
        <p>
          Existing {bill.discount}% discount subtracts{" "}
          {money(bill.discountAmount, digits, currency)}.
        </p>
      )}
      <p>{model.note}</p>
      {/* Separate published cache rules from unsupported or unverified savings. */}
      {model.cache && (
        <p>
          Cache minimum {formatCount(model.cache.minimum)} tokens · {model.cache.step}-token
          increments · {model.cache.lifetime} · no separate storage fee.
        </p>
      )}
      <p className="flex flex-wrap gap-3">
        {model.sources.map((link, index) => (
          <a key={link} target="_blank" rel="noreferrer" href={link}>
            {index === 0 ? "Pricing source" : "Rules " + index}
            <ArrowUpRight size={13} />
          </a>
        ))}
      </p>
    </div>
  );
}

// Explain why a seemingly cheaper feature was skipped on each winning destination.
function constraintNotes(analysis: Analysis, bill: Analysis["baseline"]) {
  const { row } = analysis;
  const { model, batches } = bill;
  const notes = [];
  // A batch reversal already has an explanation in the recommendation.
  const alreadyExplained = analysis.winner?.kind === "keep" && analysis.baseline.batches > 0;

  if (!row.delay) {
    notes.push("All requests need an immediate response.");
  } else if (!model.batch) {
    notes.push("No verified discounted batch rate.");
  } else if (!batches && !alreadyExplained) {
    notes.push("Batching did not reduce the final bill or no full request qualified.");
  }

  if (!row.prefix) {
    notes.push("No repeated input.");
  } else if (!model.cache) {
    notes.push("Cache terms could not be verified.");
  } else if (!prefixTokens(row, model)) {
    notes.push("Repeated prefix below " + formatCount(model.cache.minimum) + " tokens.");
  } else if (!bill.groups.some((group) => group.reads)) {
    notes.push(
      bill.penalty
        ? "Writes would cost more than reuse saves."
        : "No cheaper warm hits under this split and hit rate.",
    );
  }

  return notes.join(" ");
}

// Top suggested options with clickable cards/rows opening full modal with graphs + Cards/Details toggle.
function SuggestedOptions({
  analysis,
  digits,
  currency,
}: {
  analysis: Analysis;
  digits: number;
  currency: CurrencyFormat;
}) {
  const all = analysis.allOptions;
  const originalTier = tiers[analysis.original.proof.level]!;
  const cash = (value: bigint) => money(value, digits, currency);
  return (
    <SuggestedOptionCards
      items={all.map((option) => ({
        id: option.model.id,
        provider: option.model.provider,
        name: option.model.name,
        allocated: option.allocated,
        batched: option.batched,
        total: option.total,
        requests: option.requests,
        batchesCount: option.batches,
        hitsCount: option.hits,
        savingRange: option.savingRange,
        tier: tiers[option.proof.level]!,
        originalTier,
        batchesText: option.batches ? `${formatCount(option.batches)} batched` : "Online only",
        detailBadge: option.kind === "keep" ? "No migration" : "Migration",
        confidence: option.proof.assessment.confidence,
        eligible: option.eligible,
        rejectionReason: option.reason,
        isWinner:
          option.eligible &&
          analysis.winner?.kind !== "route" &&
          analysis.winner?.target.model.id === option.model.id,
        comparison: option.proof.assessment.comparison,
        support: option.proof.assessment.support,
        basis: option.proof.basis,
        judgment: option.proof.judgment,
        benchmarkSource: option.proof.assessment.benchmarkSource,
        applicationSource: option.proof.assessment.applicationSource,
        qualitySource: option.proof.source,
        ratesSource: option.model.sources[0],
        checkedOn: option.proof.assessment.checkedOn,
        onlineInput: option.model.online.input,
        onlineOutput: option.model.online.output,
        batchInput: option.model.batch?.input,
        batchOutput: option.model.batch?.output,
        cacheRead: option.model.cache?.read,
        cacheWrite: option.model.cache?.write,
        cacheMin: option.model.cache?.minimum,
        cacheLifetime: option.model.cache?.lifetime,
        maxInput: option.model.maxInput,
        maxOutput: option.model.maxOutput,
        context: option.model.context,
        modelNote: option.model.note,
      }))}
      baselineTotal={analysis.baseline.total}
      totalEligible={analysis.alternatives.length}
      switchingOff={!analysis.row.allowSwitch}
      cash={cash}
    />
  );
}

// Rank entire workloads on equivalent terms. Cautious mode keeps replacement prices informational.
function Options({
  analysis,
  digits,
  currency,
}: {
  analysis: Analysis;
  digits: number;
  currency: CurrencyFormat;
}) {
  // Each host has a full evidence panel. Mount these only after the visitor
  // opens the comparison, then retain nested expansion state during edits.
  const [visited, setVisited] = useState(false);
  const count = analysis.alternatives.length;
  return (
    <details
      onToggle={(event) => {
        if (event.currentTarget.open) {
          setVisited(true);
        }
      }}
    >
      <summary>Compare models · {count} eligible</summary>
      {visited && (
        <>
          <p>
            Showing {Math.min(count, 3)} of {count} distinct eligible options
            {analysis.options.some((o) => !o.eligible)
              ? " plus rejected alternatives to complete the top three"
              : ""}
            .{" "}
            {analysis.row.allowSwitch
              ? ""
              : "Switching is disabled. Replacements are for comparison only."}{" "}
            Hosted variants count once.
          </p>
          {analysis.options.map((option) => (
            <div
              className={`option ${!option.eligible ? "is-rejected" : ""}`}
              key={option.model.id}
            >
              <div className="flex flex-wrap justify-between gap-2">
                <b>
                  {option.model.provider} · {option.model.name}
                </b>
                <strong>
                  {option.total !== null
                    ? `${money(option.total, digits, currency)}/mo`
                    : "Exceeds limits"}
                </strong>
              </div>
              <p>
                {tiers[option.proof.level]} for {analysis.row.task} ·{" "}
                {option.proof.assessment.confidence} ·{" "}
                {option.batches ? formatCount(option.batches) + " batched" : "Online only"} ·{" "}
                {!option.eligible
                  ? "Not recommended"
                  : option.kind === "keep"
                    ? "No migration"
                    : "Requires migration"}
              </p>
              {!option.eligible && option.reason && (
                <p className="error">Why not recommended: {option.reason}</p>
              )}
              <CapabilityNote assessment={option.proof.assessment} />
              {/* Describe the source separately from our tier so a proxy cannot look like a measured score. */}
              <p>
                <b>{option.proof.basis}</b> · {option.proof.judgment}
              </p>
              <a href={option.proof.source} target="_blank" rel="noreferrer">
                Quality evidence <ArrowUpRight size={13} />
              </a>
              <a className="ml-4" href={option.model.sources[0]} target="_blank" rel="noreferrer">
                Rates <ArrowUpRight size={13} />
              </a>
            </div>
          ))}
          <details>
            <summary>Eligibility by host</summary>
            {analysis.checks.map((check) => (
              <details key={check.model.id}>
                <summary>
                  {check.model.provider} · {check.model.name} — {check.reason ?? "Eligible"}
                </summary>
                <p>
                  {tiers[check.proof.level]} for {analysis.row.task} · {check.proof.basis}
                </p>
                <CapabilityNote assessment={check.proof.assessment} />
                <p>{check.proof.judgment}</p>
                {check.proof.source && (
                  <a href={check.proof.source} target="_blank" rel="noreferrer">
                    View source <ArrowUpRight size={13} />
                  </a>
                )}
              </details>
            ))}
          </details>
        </>
      )}
    </details>
  );
}

// The four successive bills mirror the exact order used by the engine.
function Audit({
  analysis,
  digits,
  currency,
}: {
  analysis: Analysis;
  digits: number;
  currency: CurrencyFormat;
}) {
  const winner = analysis.winner;
  const cash = (value: bigint) => money(value, digits, currency);

  return (
    <details>
      <summary>Inspect bill and assumptions</summary>
      <p>
        Each change uses the previous bill. Allocations use the same token lengths and delay share.
        Split different request types into separate rows.
      </p>
      {winner && (
        <div className="stages">
          <span>
            Current <b>{cash(analysis.baseline.total)}</b>
          </span>
          <span>
            After allocation <b>{cash(winner.allocated)}</b>
          </span>
          <span>
            After batch <b>{cash(winner.batched)}</b>
          </span>
          <span>
            After cache <b>{cash(winner.total)}</b>
          </span>
        </div>
      )}
      <p>
        Online hits {analysis.row.onlineHit}% · Batch hits {analysis.row.batchHit}% · Repeated
        prefix {analysis.row.prefix}% · Can wait {analysis.row.delay}% · DeepSeek off-peak{" "}
        {analysis.row.offPeak}%.
      </p>
      {analysis.row.discount > 0 && winner && winner.kind !== "keep" && (
        <p>
          Moved traffic loses the original {analysis.row.discount}% discount. The baseline discount
          was {cash(analysis.baseline.discountAmount)}.
        </p>
      )}
      {/* Show the baseline even if there is no qualifying destination. */}
      <h4>Current charges</h4>
      {!analysis.row.currentBatch && !analysis.row.currentCache && !analysis.row.discount && (
        <p>Standard online text pricing with no existing discounts.</p>
      )}
      <Destination bill={analysis.baseline} digits={digits} currency={currency} />
      {winner && (
        <>
          <h4>Proposed charges</h4>
          {winner.parts.map((part) => (
            <Destination
              bill={part.best}
              digits={digits}
              currency={currency}
              key={part.best.model.id}
            />
          ))}
        </>
      )}
    </details>
  );
}

// Provide one inspectable recommendation per row and a direct path back to its editor.
export default function Breakdown({
  report,
  edit,
  fullPageHref,
}: {
  report: Report;
  edit: (index: number) => void;
  fullPageHref?: string;
}) {
  const { currency } = useCurrency();
  const digits = precision(report, currency.rate);
  const cash = (value: bigint) => money(value, digits, currency);

  return (
    <section id="breakdown">
      <div className="breakdown-head">
        <h2>Workload breakdown</h2>
        {fullPageHref && (
          <Link className="full-page-link" href={fullPageHref}>
            Open full-page breakdown <ArrowUpRight size={15} />
          </Link>
        )}
      </div>
      <p className="hint">
        Compare percentages in percentage points (pp) and judge ratings in points out of 10. Small
        differences may be noise. Check quality and token use on your own tasks before migrating.
      </p>
      {report.analyses.map((analysis, index) => {
        const winner = analysis.winner;
        return (
          <article className="panel editor" key={index}>
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h3>{analysis.row.name}</h3>
              <button onClick={() => edit(index)}>
                <Pencil size={14} />
                Edit workload
              </button>
            </div>
            <p>
              {analysis.original.model.provider} · {analysis.original.model.name} ·{" "}
              {analysis.row.task} · {analysis.row.preference}
            </p>
            <p className="hint">
              {analysis.row.strategy} · {analysis.row.application}
            </p>
            {analysis.original.reason && (
              <p className="error">Current model — {analysis.original.reason}</p>
            )}
            <SpotlightCard
              className={`recommendation ${winner ? (winner.saving < 0n ? "is-loss" : "is-ready") : "is-blocked"}`}
              spotlightColor="rgba(97, 66, 229, 0.11)"
            >
              <RecommendationHeader
                badgeText={
                  winner
                    ? winner.kind === "switch"
                      ? "Recommended switch"
                      : winner.kind === "route"
                        ? "Recommended route"
                        : "Current model best"
                    : "Action needed"
                }
                confidence={winner?.proof.assessment.confidence}
                saving={winner?.saving}
                blocked={!winner}
                cash={cash}
              />
              <h4>{winner ? planLabel(winner) : "No eligible plan"}</h4>
              <strong className="rec-price">
                {cash(analysis.baseline.total)}{" "}
                {winner && (
                  <>
                    → {cash(winner.total)} / month ·{" "}
                    {winner.saving < 0n
                      ? cash(-winner.saving) + " increase"
                      : cash(winner.saving) + " saved"}
                  </>
                )}
              </strong>
              {winner && winner.savingRange.low !== winner.savingRange.high && (
                <p className="hint">
                  Expected savings range: {cash(winner.savingRange.low)} to{" "}
                  {cash(winner.savingRange.high)}/month (±15% token/length variance on switched
                  traffic).
                </p>
              )}
              <p>{analysis.reason}</p>
              <CapabilityNote assessment={(winner?.proof ?? analysis.original.proof).assessment} />
              {winner?.parts.map(({ best }) => (
                <p key={best.model.id}>
                  {best.model.name} · {formatCount(best.batches)} batched ·{" "}
                  {formatCount(best.groups.reduce((sum, group) => sum + group.hits, 0))} cache hits.{" "}
                  {constraintNotes(analysis, best)}
                </p>
              ))}
              {winner && (
                <OptimizationDiagram
                  nodes={[
                    { label: "Current", amount: analysis.baseline.total },
                    { label: "Model", amount: winner.allocated },
                    { label: "Batch", amount: winner.batched },
                    { label: "Cache", amount: winner.total },
                  ]}
                  cash={cash}
                />
              )}
            </SpotlightCard>
            <SuggestedOptions analysis={analysis} digits={digits} currency={currency} />
            {/* A pilot never contributes to the headline without explicit confirmation. */}
            {analysis.pilot && (
              <div className="routing-pilot">
                <b>
                  Potential routing saving · +{cash(analysis.pilotSaving)}/month (unconfirmed,{" "}
                  {analysis.row.easy}% easy share)
                </b>
                <p>
                  {planLabel(analysis.pilot)} for {cash(analysis.pilot.total)}/month (
                  {cash(analysis.pilot.saving)}/month vs baseline). Excluded from headline savings
                  until confirmed.
                </p>
                <CapabilityNote assessment={analysis.pilot.proof.assessment} />
                <button
                  onClick={() => {
                    edit(index);
                    requestAnimationFrame(() => {
                      const advanced = document.querySelector<HTMLDetailsElement>(
                        "#workloads .fields details",
                      );
                      if (advanced) {
                        advanced.open = true;
                      }
                      document.getElementById("easy")?.focus();
                    });
                  }}
                >
                  Review easy requests
                </button>
              </div>
            )}
            <Options analysis={analysis} digits={digits} currency={currency} />
            <Audit analysis={analysis} digits={digits} currency={currency} />
          </article>
        );
      })}
    </section>
  );
}
