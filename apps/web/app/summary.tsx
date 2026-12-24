// Shows monthly and annual changes separately from the optional commitment offer.

import Link from "next/link";
import {
  ArrowDown,
  ArrowUpRight,
  ChartNoAxesColumn,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";
import dynamic from "next/dynamic";
import { tiers, USD, type Report, type Snapshot } from "@infarence/engine";
import { money, precision, type CurrencyFormat } from "./amounts";
import { CurrencyPicker, useCurrency } from "./currency";
import { CountUpMoney, SpotlightCard } from "./reactbits";

const ContributionBars = dynamic(() => import("./contribution-bars"), { ssr: false });

const tierRank: Record<string, number> = {
  Unverified: 0,
  Supported: 1,
  General: 2,
  Frontier: 3,
};

type QualityImpactItem = {
  key: string;
  workload: string;
  task: string;
  routeShare?: number;
  fromModel: string;
  toModel: string;
  fromTier?: string;
  toTier?: string;
  tierChangeLabel: string;
  tierDirection: "same" | "up" | "down" | "unknown";
  confidence?: "Same model" | "Tested" | "Untested";
  detail: string;
  judgment?: string;
};

function cleanDetail(detail: string, confidence?: string) {
  const cleaned = confidence
    ? detail.replace(new RegExp(`^${confidence}\\s*·\\s*`, "i"), "")
    : detail;
  return cleaned.trim();
}

function formatWorkloadTitle(name: string, task: string) {
  if (name.toLowerCase().includes(task.toLowerCase())) {
    return name;
  }
  return `${name} · ${task}`;
}

function describeTierShift(fromTier?: string, toTier?: string) {
  if (!fromTier || !toTier) {
    return { label: "Tier verified", direction: "unknown" as const };
  }
  const fromIdx = tierRank[fromTier];
  const toIdx = tierRank[toTier];
  if (fromIdx === undefined || toIdx === undefined || fromIdx === toIdx) {
    return { label: `Same tier (${toTier})`, direction: "same" as const };
  }
  if (toIdx > fromIdx) {
    return { label: `Upgrade (${fromTier} → ${toTier})`, direction: "up" as const };
  }
  return { label: `Lower tier (${fromTier} → ${toTier})`, direction: "down" as const };
}

function qualityImpacts(report: Report | Snapshot): QualityImpactItem[] {
  const items: QualityImpactItem[] = [];
  report.analyses.forEach((analysis, index) => {
    if ("row" in analysis) {
      const winner = analysis.winner;
      if (!winner || winner.kind === "keep") {
        return;
      }
      const fromTier = tiers[analysis.original.proof.level];
      const toTier = tiers[winner.proof.level];
      const shift = describeTierShift(fromTier, toTier);
      items.push({
        key: `${analysis.row.name}-${index}`,
        workload: analysis.row.name || `Workload ${index + 1}`,
        task: analysis.row.task,
        routeShare: winner.kind === "route" ? analysis.row.easy : undefined,
        fromModel: `${analysis.original.model.provider} · ${analysis.original.model.name}`,
        toModel: `${winner.target.model.provider} · ${winner.target.model.name}`,
        fromTier,
        toTier,
        tierChangeLabel: shift.label,
        tierDirection: shift.direction,
        confidence: winner.proof.assessment.confidence,
        detail: cleanDetail(winner.proof.assessment.comparison, winner.proof.assessment.confidence),
        judgment: winner.proof.judgment,
      });
      return;
    }

    const winner = analysis.winner;
    if (!winner || winner.kind === "keep") {
      return;
    }
    const fromTier = analysis.baseline.tier;
    const toTier = winner.tier;
    const shift = describeTierShift(fromTier, toTier);
    const targetPart = winner.parts[winner.parts.length - 1] ?? winner.parts[0];
    items.push({
      key: `saved-${index}`,
      workload: `Workload ${index + 1}`,
      task: analysis.inputs.task,
      routeShare: winner.kind === "route" ? analysis.inputs.easy : undefined,
      fromModel: `${analysis.baseline.model.provider} · ${analysis.baseline.model.name}`,
      toModel: targetPart
        ? `${targetPart.model.provider} · ${targetPart.model.name}`
        : `${analysis.baseline.model.provider} · ${analysis.baseline.model.name}`,
      fromTier,
      toTier,
      tierChangeLabel: shift.label,
      tierDirection: shift.direction,
      confidence: winner.assessment?.confidence,
      detail: cleanDetail(
        winner.assessment?.comparison ??
          "Saved quality tier evaluation preserved from snapshot creation.",
        winner.assessment?.confidence,
      ),
    });
  });
  return items;
}

// The compact mobile preview and full report must agree on direction and precision.
export function monthlyChange(
  summary: { saving: bigint },
  digits: number,
  currency?: CurrencyFormat,
) {
  const increase = summary.saving < 0n;
  return {
    increase,
    label: increase ? "Monthly increase" : "Monthly savings",
    amount: money(increase ? -summary.saving : summary.saving, digits, currency),
  };
}

// Compute safe visual bar percentages (0..100) for comparing baseline vs proposed spend.
function billBarPercent(amount: bigint, max: bigint) {
  if (max <= 0n || amount <= 0n) {
    return 0;
  }
  const scaled = Number((amount * 1000n) / max) / 10;
  return Math.max(3, Math.min(100, scaled));
}

// Both the live editor and immutable report use this same signed savings summary.
export function Summary({
  report,
  breakdownHref,
  children,
}: {
  report: Report | Snapshot;
  breakdownHref?: string;
  children: React.ReactNode;
}) {
  const { currency } = useCurrency();
  const summary = report.summary;
  const digits = precision(report, currency.rate);
  const cash = (value: bigint) => money(value, digits, currency);

  // Display only the known baseline when any row is missing a qualifying plan.
  if (!summary) {
    return (
      <aside id="estimate" tabIndex={-1} className="panel editor" role="status">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>
            Current bill <CountUpMoney value={report.current} format={cash} />
          </h2>
          <CurrencyPicker compact />
        </div>
        <p className="hint">
          No complete plan meets your constraints. Review the affected workloads on the breakdown
          page.
        </p>
        {breakdownHref ? (
          <Link href={breakdownHref}>
            Check eligibility <ArrowUpRight size={16} />
          </Link>
        ) : (
          <a href="#breakdown">
            Check eligibility <ArrowDown size={16} />
          </a>
        )}
        {children}
      </aside>
    );
  }

  // Use the same sign for the annual and monthly explanation.
  const { increase, label, amount } = monthlyChange(summary, digits, currency);
  const maxBill = report.current > summary.optimized ? report.current : summary.optimized;
  const currentWidth = billBarPercent(report.current, maxBill);
  const optimizedWidth = billBarPercent(summary.optimized, maxBill);
  const committedWidth = billBarPercent(summary.committed, maxBill);
  const hasRange = summary.savingRange && summary.savingRange.low !== summary.savingRange.high;
  const potentialRouting = summary.potentialRoutingSaving ?? 0n;
  const switches = qualityImpacts(report);

  return (
    <aside id="estimate" tabIndex={-1}>
      {/* Present technical results first. Never describe a cost increase as money saved. */}
      <SpotlightCard className="panel estimate" spotlightColor="rgba(118, 239, 214, 0.16)">
        <section aria-label="Estimated costs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>
              <TrendingDown size={19} />
              Monthly estimate
            </h2>
            <CurrencyPicker compact />
          </div>
          <div className="metrics">
            <div>
              Current bill
              <strong>
                <CountUpMoney value={report.current} format={cash} />
              </strong>
            </div>
            <div>
              Optimized bill
              <strong>
                <CountUpMoney value={summary.optimized} format={cash} />
              </strong>
            </div>
          </div>
          <div
            className={amount.length > 12 ? "savings compact-amount" : "savings"}
            role="status"
            aria-atomic="true"
          >
            <span>{label}</span>
            <strong className={increase ? "loss" : ""}>
              <CountUpMoney value={increase ? -summary.saving : summary.saving} format={cash} />
            </strong>
            <p>
              <CountUpMoney value={increase ? -summary.annual : summary.annual} format={cash} />{" "}
              {increase ? "more" : "saved"} per year
            </p>
            {hasRange && summary.savingRange && (
              <p className="savings-range">
                Likely range: {cash(summary.savingRange.low)} to {cash(summary.savingRange.high)}
                /mo (±15% token/length variance on model switches)
              </p>
            )}
          </div>
          {potentialRouting > 0n && (
            <div className="potential-routing">
              <span>Unconfirmed routing upside</span>
              <strong>+{cash(potentialRouting)}/mo potential saving</strong>
              <small>Excluded from headline until you confirm an easy-request split.</small>
            </div>
          )}
          {/* Visual animated spend trajectory bars comparing current, technical and committed spend. */}
          <div className="bill-bars" aria-hidden="true">
            <div className="bill-bar-row">
              <span>Current</span>
              <div className="bill-track">
                <div className="bill-fill current" style={{ width: `${currentWidth}%` }} />
              </div>
            </div>
            <div className="bill-bar-row">
              <span>Optimized</span>
              <div className="bill-track">
                <div
                  className={`bill-fill ${increase ? "loss" : "optimized"}`}
                  style={{ width: `${optimizedWidth}%` }}
                />
              </div>
            </div>
            {summary.commitment > 0n && (
              <div className="bill-bar-row">
                <span>Meterline</span>
                <div className="bill-track">
                  <div className="bill-fill committed" style={{ width: `${committedWidth}%` }} />
                </div>
              </div>
            )}
          </div>
          {/* Only confirmed results expose the sharing and contact actions. */}
          {children}
        </section>
      </SpotlightCard>
      {/* Explain what changes in workload quality whenever any row switches or routes models. */}
      <SpotlightCard
        className="panel editor quality-impact"
        spotlightColor="rgba(97, 66, 229, 0.10)"
      >
        <section aria-label="Quality of work impact">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>
              <ShieldCheck size={19} />
              Quality of work if switched
            </h2>
            <span className="count">
              {switches.length ? `${switches.length} switched` : "Unchanged"}
            </span>
          </div>
          {switches.length ? (
            <ul className="quality-impact-list">
              {switches.map((item) => (
                <li key={item.key} className="quality-impact-item">
                  <div className="quality-impact-head">
                    <b>{formatWorkloadTitle(item.workload, item.task)}</b>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`tier-shift ${item.tierDirection}`}>
                        {item.tierChangeLabel}
                      </span>
                      {item.confidence && (
                        <span
                          className={`confidence-pill ${
                            item.confidence === "Tested"
                              ? "tested"
                              : item.confidence === "Untested"
                                ? "untested"
                                : "same"
                          }`}
                        >
                          {item.confidence}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="quality-path">
                    {item.routeShare !== undefined
                      ? `Route ${item.routeShare}% of traffic from ${item.fromModel} to ${item.toModel}`
                      : `${item.fromModel} → ${item.toModel}`}
                  </p>
                  <p className="quality-detail">
                    {item.detail}
                    {item.judgment ? ` ${item.judgment}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint mt-2">
              All workloads stay on their current models — quality tier and benchmark capability are
              unchanged; savings come from batching and caching only.
            </p>
          )}
        </section>
      </SpotlightCard>
      {/* Match every chart row with an accessible label and a signed dollar amount. */}
      <ContributionChart
        contributions={summary.contributions}
        cash={cash}
        breakdownHref={breakdownHref}
      />
      {/* The fictional commitment is optional and applies once to eligible list-price charges. */}
      <SpotlightCard className="offer" spotlightColor="rgba(97, 66, 229, 0.12)">
        <section>
          <h3>
            Meterline commitment <span>Optional</span>
          </h3>
          <p>
            20% off eligible published rates would save another{" "}
            <b>
              <CountUpMoney value={summary.commitment} format={cash} />
            </b>
            , bringing the bill to{" "}
            <b>
              <CountUpMoney value={summary.committed} format={cash} />
              /month
            </b>
            . Negotiated rates are excluded.
          </p>
        </section>
      </SpotlightCard>
    </aside>
  );
}

// Recharts requires numeric dollars, so only the bar lengths use floating point.
// The accessible amounts always use the same exact units as the headline.
function ContributionChart({
  contributions,
  cash,
  breakdownHref,
}: {
  contributions: NonNullable<(Report | Snapshot)["summary"]>["contributions"];
  cash: (value: bigint) => string;
  breakdownHref?: string;
}) {
  const chart = contributions.map((contribution) => ({
    name: contribution.lever,
    value: Number(contribution.value) / Number(USD),
  }));
  const hasNegative = contributions.some((item) => item.value < 0n);

  return (
    <SpotlightCard className="panel editor breakdown-chart">
      <section>
        <h2>
          <ChartNoAxesColumn size={19} />
          Technical savings
        </h2>
        <p className="caption mt-1">
          Order: <b>Model switch / routing</b> → <b>Batching</b> → <b>Caching</b>. Each step prices
          the remaining bill so savings never double-count.
          {hasNegative &&
            " Negative values mean a step gave up an existing discount or paid higher mode rates for a lower overall bill."}
        </p>
        <div className="plot">
          <div aria-hidden="true" className="plot-labels">
            {chart.map((item) => (
              <span key={item.name}>{item.name}</span>
            ))}
          </div>
          <div aria-hidden="true" className="relative min-w-0">
            {/* Size the bars from the label columns even when an exact dollar amount wraps. */}
            <div className="absolute inset-0">
              <ContributionBars chart={chart} />
            </div>
          </div>
          <div className="plot-values text-right">
            {contributions.map((contribution) => (
              <strong key={contribution.lever}>
                <span className="sr-only">{contribution.lever} </span>
                {cash(contribution.value)}
              </strong>
            ))}
          </div>
        </div>
        <div className="breakdown-links">
          {breakdownHref ? (
            <Link className="primary" href={breakdownHref}>
              See workload breakdown <ArrowUpRight size={16} />
            </Link>
          ) : (
            <a className="primary" href="#breakdown">
              See workload breakdown <ArrowDown size={16} />
            </a>
          )}
        </div>
      </section>
    </SpotlightCard>
  );
}
