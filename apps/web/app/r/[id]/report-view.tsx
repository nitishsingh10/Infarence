// Presents a saved report and opens an isolated, editable copy on request.

"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, ArrowLeft, ArrowUpRight } from "lucide-react";
import { defaults, type Snapshot } from "@infarence/engine";
import CapabilityNote from "../../capability-note";
import { money, precision } from "../../amounts";
import { CurrencyPicker, useCurrency } from "../../currency";
import { formatCount } from "../../display";
import { draft } from "../../drafts";
import Estimator from "../../estimator";
import Share from "../../share";
import { Summary } from "../../summary";
import {
  OptimizationDiagram,
  RecommendationHeader,
  SuggestedOptionCards,
} from "../../optimization-cards";
import { SpotlightCard } from "../../reactbits";

const recommendationTitles = {
  keep: "Keep the current model",
  switch: "Switch models",
  route: "Route easy requests",
};

// Public pages never retrieve private labels or lead fields. Each editable copy uses new names.
export default function ReportView({
  data,
  id,
  fullPage = false,
}: {
  data: Snapshot;
  id: string;
  fullPage?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const { currency } = useCurrency();
  const digits = precision(data, currency.rate);
  const cash = (value: bigint) => money(value, digits, currency);

  if (editing) {
    return (
      <>
        <div className="report-heading">
          <div>
            <h1>Editing a copy</h1>
            <p>
              Today’s rates apply. Save a new link to keep this copy. The original stays unchanged.
            </p>
          </div>
          <button onClick={() => setEditing(false)}>
            <ArrowLeft size={16} />
            Return to original
          </button>
        </div>
        <Estimator
          copy={data.analyses.map((analysis, index) =>
            draft({
              ...analysis.inputs,
              strategy: analysis.inputs.strategy ?? defaults.strategy,
              application: analysis.inputs.application ?? defaults.application,
              trafficPattern: analysis.inputs.trafficPattern ?? defaults.trafficPattern,
              name: "Workload " + (index + 1),
            }),
          )}
        />
      </>
    );
  }

  return (
    <>
      <div className="report-heading">
        <div>
          {fullPage && (
            <Link className="back-link" href={`/r/${id}`}>
              <ArrowLeft size={15} /> Back to report summary
            </Link>
          )}
          <h1>{fullPage ? "Full workload breakdown" : "Saved cost report"}</h1>
          <p>
            {currency.code} · Rates checked {data.checkedOn} · {data.analyses.length} workload
            {data.analyses.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {fullPage && <CurrencyPicker />}
          <button onClick={() => setEditing(true)}>
            <Copy size={16} />
            Edit a copy
          </button>
        </div>
      </div>
      {fullPage ? (
        <div className="full-breakdown">
          {data.summary && (
            <SpotlightCard className="panel estimate breakdown-banner">
              <div className="breakdown-banner-grid">
                <div>
                  <span>Current</span>
                  <strong>{cash(data.current)}</strong>
                </div>
                <div>
                  <span>Optimized</span>
                  <strong>{cash(data.summary.optimized)}</strong>
                </div>
                <div>
                  <span>{data.summary.saving < 0n ? "Monthly increase" : "Monthly savings"}</span>
                  <strong className={data.summary.saving < 0n ? "loss" : "saved"}>
                    {cash(data.summary.saving < 0n ? -data.summary.saving : data.summary.saving)}
                  </strong>
                </div>
                <div>
                  <span>Meterline (optional −20%)</span>
                  <strong>{cash(data.summary.committed)}/mo</strong>
                </div>
              </div>
            </SpotlightCard>
          )}
          <section id="breakdown">
            <h2>Workload breakdown</h2>
            {data.analyses.map((analysis, index) => (
              <SavedWorkload
                key={index}
                analysis={analysis}
                workloadNumber={index + 1}
                cash={cash}
              />
            ))}
          </section>
        </div>
      ) : (
        <div className="cards saved-report grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.14fr_1fr]">
          {/* Put the headline first on phones and reuse the signed contribution chart. */}
          <Summary report={data} breakdownHref={`/r/${id}/breakdown`}>
            <Share savedId={id} action={data.summary?.action ?? "report"} />
          </Summary>
          <section id="breakdown">
            <div className="breakdown-head">
              <h2>Workload breakdown</h2>
              <Link className="full-page-link" href={`/r/${id}/breakdown`}>
                Full-page view <ArrowUpRight size={15} />
              </Link>
            </div>
            {data.analyses.map((analysis, index) => (
              <SavedWorkload
                key={index}
                analysis={analysis}
                workloadNumber={index + 1}
                cash={cash}
              />
            ))}
          </section>
        </div>
      )}
      <footer>
        Engine {data.engineVersion} · Prices {data.pricingVersion} · Quality {data.qualityVersion}
      </footer>
    </>
  );
}

// This view reads the saved values directly. Editing a copy is the only path back
// to the current engine, whose catalog may differ from the stored report.
function SavedWorkload({
  analysis,
  workloadNumber,
  cash,
}: {
  analysis: Snapshot["analyses"][number];
  workloadNumber: number;
  cash: (amount: bigint) => string;
}) {
  const {
    inputs,
    baseline,
    winner,
    reason,
    alternatives,
    options,
    allOptions,
    pilotSaving,
    excluded,
    eligible,
  } = analysis;
  const shownOptions =
    allOptions && allOptions.length > 0
      ? allOptions
      : options && options.length > 0
        ? options
        : alternatives.map((item) => ({
            ...item,
            eligible: true,
            rejectionReason: null as string | null,
          }));

  return (
    <article className="panel editor">
      <h3>
        Workload {workloadNumber} · {inputs.task}
      </h3>
      <p>
        {baseline.model.provider} · {baseline.model.name} · {inputs.preference}
      </p>
      <p>
        {formatCount(inputs.monthlyRequests)} monthly requests · {formatCount(inputs.inputTokens)}{" "}
        input and {formatCount(inputs.outputTokens)} output tokens per request
      </p>
      {inputs.strategy && inputs.application && (
        <p>
          {inputs.strategy} · {inputs.application} · Benchmark changes use percentage points (pp)
          for percentages and points for ratings out of 10.
        </p>
      )}
      {/* Render the saved allocation, including both destinations of a routing plan. */}
      <SpotlightCard
        className={`recommendation ${winner ? (winner.saving < 0n ? "is-loss" : "is-ready") : "is-blocked"}`}
        spotlightColor="rgba(97, 66, 229, 0.11)"
      >
        <RecommendationHeader
          badgeText={winner ? recommendationTitles[winner.kind] : "No eligible plan"}
          confidence={winner?.assessment?.confidence}
          saving={winner?.saving}
          blocked={!winner}
          cash={cash}
        />
        <h4>{winner ? recommendationTitles[winner.kind] : "No eligible plan"}</h4>
        <strong className="rec-price">
          {cash(baseline.total)}
          {winner && " → " + cash(winner.total) + " / month"}
        </strong>
        {winner && (
          <p>
            {cash(winner.saving < 0n ? -winner.saving : winner.saving)}{" "}
            {winner.saving < 0n ? "increase" : "saved"} per month
            {winner.savingRange &&
              winner.savingRange.low !== winner.savingRange.high &&
              ` (range ${cash(winner.savingRange.low)} to ${cash(winner.savingRange.high)}/mo)`}
          </p>
        )}
        <p>{reason}</p>
        <CapabilityNote assessment={winner?.assessment} />
        {winner?.parts.map((part) => (
          <p key={part.model.id}>
            <b>
              {part.model.provider} · {part.model.name}
            </b>
            <br />
            {formatCount(part.requests)} requests · {formatCount(part.batches)} batched ·{" "}
            {formatCount(part.hits)} cache hits · {cash(part.total)}
          </p>
        ))}
        {winner && (
          <OptimizationDiagram
            nodes={[
              { label: "Current", amount: baseline.total },
              { label: "Model", amount: winner.allocated },
              { label: "Batch", amount: winner.batched },
              { label: "Cache", amount: winner.total },
            ]}
            cash={cash}
          />
        )}
      </SpotlightCard>
      {pilotSaving !== undefined && pilotSaving > 0n && (
        <div className="routing-pilot">
          <b>
            Potential routing saving · +{cash(pilotSaving)}/month (unconfirmed, {inputs.easy}% easy
            share)
          </b>
          <p>Excluded from saved headline totals until confirmed in an editable copy.</p>
        </div>
      )}
      {shownOptions.length > 0 && (
        <SuggestedOptionCards
          items={shownOptions.map((option) => ({
            id: option.model.id,
            provider: option.model.provider,
            name: option.model.name,
            allocated: "allocated" in option ? option.allocated : undefined,
            batched: "batched" in option ? option.batched : undefined,
            total: option.total,
            requests: "requests" in option ? option.requests : inputs.monthlyRequests,
            batchesCount: option.batches,
            hitsCount: "hits" in option ? option.hits : undefined,
            savingRange: "savingRange" in option ? option.savingRange : undefined,
            tier: option.tier,
            originalTier: baseline.tier,
            batchesText: option.batches ? `${formatCount(option.batches)} batched` : "Online only",
            detailBadge: option.basis,
            confidence: option.assessment?.confidence,
            eligible: option.eligible !== false,
            rejectionReason: option.rejectionReason,
            isWinner:
              option.eligible !== false &&
              winner?.kind !== "route" &&
              winner?.parts[0]?.model.id === option.model.id,
            comparison: option.assessment?.comparison,
            support: option.assessment?.support,
            basis: option.basis,
            judgment: option.judgment,
            benchmarkSource: option.assessment?.benchmarkSource,
            applicationSource: option.assessment?.applicationSource,
            qualitySource: option.source,
            checkedOn: option.assessment?.checkedOn,
          }))}
          baselineTotal={baseline.total}
          totalEligible={eligible}
          switchingOff={!inputs.allowSwitch}
          cash={cash}
        />
      )}
      {/* Historical decisions and sources stay tied to this report's catalog versions. */}
      <details>
        <summary>Compare models · {eligible} eligible</summary>
        {shownOptions.map((option) => (
          <div
            className={`option ${option.eligible === false ? "is-rejected" : ""}`}
            key={option.model.id}
          >
            <b>
              {option.model.provider} · {option.model.name} ·{" "}
              {option.total !== null ? `${cash(option.total)}/mo` : "Exceeds limits"}
            </b>
            <p>
              {option.tier} · {option.basis} · {formatCount(option.batches)} batched
              {option.eligible === false ? " · Not recommended" : ""}
            </p>
            {option.eligible === false && option.rejectionReason && (
              <p className="error">Why not recommended: {option.rejectionReason}</p>
            )}
            <CapabilityNote assessment={option.assessment} />
            <p>{option.judgment}</p>
            {option.source && (
              <a href={option.source} target="_blank" rel="noreferrer">
                Quality evidence <ArrowUpRight size={14} />
              </a>
            )}
          </div>
        ))}
        {excluded.length > 0 && (
          <details>
            <summary>Excluded options</summary>
            {excluded.map((option) => (
              <div key={option.model.id}>
                <p>
                  {option.model.provider} · {option.model.name} — {option.reason}
                </p>
                <CapabilityNote assessment={option.assessment} />
              </div>
            ))}
          </details>
        )}
      </details>
      <details>
        <summary>Inspect bill and assumptions</summary>
        <p>
          Current model ID <code>{inputs.model}</code> · {inputs.currentBatch}% already batched ·{" "}
          {inputs.currentCache ? "Existing cache" : "No existing cache"} · {inputs.discount}%
          existing discount
        </p>
        <p>
          Repeated input {inputs.prefix}% · Online hits {inputs.onlineHit}% · Batch hits{" "}
          {inputs.batchHit}% · Can wait {inputs.delay}% · Off-peak {inputs.offPeak}%
        </p>
        <p>
          {inputs.allowSwitch ? "Full switch allowed" : "No full switch"} · {inputs.easy}% easy
          share {inputs.confirmed ? "confirmed" : "excluded from savings"}
        </p>
        {winner && (
          <p>
            After allocation {cash(winner.allocated)} · After batch {cash(winner.batched)} · After
            cache {cash(winner.total)}
          </p>
        )}
        <p>
          <a href={baseline.rates} target="_blank" rel="noreferrer">
            Original rates <ArrowUpRight size={14} />
          </a>
        </p>
        {winner?.parts.map((part) => (
          <p key={part.model.id}>
            <a href={part.rates} target="_blank" rel="noreferrer">
              {part.model.id} rates <ArrowUpRight size={14} />
            </a>
          </p>
        ))}
      </details>
    </article>
  );
}
