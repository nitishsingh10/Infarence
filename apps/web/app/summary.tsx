// Shows monthly and annual changes separately from the optional commitment offer.

import { ArrowDown, ChartNoAxesColumn, TrendingDown } from "lucide-react";
import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, ReferenceLine } from "recharts";
import { USD, type Report, type Snapshot } from "@infarence/engine";
import { money, precision } from "./amounts";

// The compact mobile preview and full report must agree on direction and precision.
export function monthlyChange(summary: { saving: bigint }, digits: number) {
  const increase = summary.saving < 0n;
  return {
    increase,
    label: increase ? "Monthly increase" : "Monthly savings",
    amount: money(increase ? -summary.saving : summary.saving, digits),
  };
}

// Both the live editor and immutable report use this same signed savings summary.
export function Summary({
  report,
  children,
}: {
  report: Report | Snapshot;
  children: React.ReactNode;
}) {
  const summary = report.summary;
  const digits = precision(report);
  const cash = (value: bigint) => money(value, digits);

  // Display only the known baseline when any row is missing a qualifying plan.
  if (!summary) {
    return (
      <aside id="estimate" tabIndex={-1} className="panel editor" role="status">
        <h2>Current bill {cash(report.current)}</h2>
        <p className="hint">
          No complete plan meets your constraints. Review the affected workloads below.
        </p>
        <a href="#breakdown">
          Check eligibility <ArrowDown size={16} />
        </a>
        {children}
      </aside>
    );
  }

  // Use the same sign for the annual and monthly explanation.
  const { increase, label, amount } = monthlyChange(summary, digits);

  return (
    <aside id="estimate" tabIndex={-1}>
      {/* Present technical results first. Never describe a cost increase as money saved. */}
      <section className="panel estimate" aria-label="Estimated costs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>
            <TrendingDown size={19} />
            Monthly estimate
          </h2>
          <span className="tag">USD</span>
        </div>
        <div className="metrics">
          <div>
            Current bill<strong>{cash(report.current)}</strong>
          </div>
          <div>
            Optimized bill<strong>{cash(summary.optimized)}</strong>
          </div>
        </div>
        <div
          className={amount.length > 12 ? "savings compact-amount" : "savings"}
          role="status"
          aria-atomic="true"
        >
          <span>{label}</span>
          <strong className={increase ? "loss" : ""}>{amount}</strong>
          <p>
            {cash(increase ? -summary.annual : summary.annual)} {increase ? "more" : "saved"} per
            year
          </p>
        </div>
        {/* Only confirmed results expose the sharing and contact actions. */}
        {children}
      </section>
      {/* Match every chart row with an accessible label and a signed dollar amount. */}
      <ContributionChart contributions={summary.contributions} cash={cash} />
      {/* The fictional commitment is optional and applies once to eligible list-price charges. */}
      <section className="offer">
        <h3>
          Meterline commitment <span>Optional</span>
        </h3>
        <p>
          20% off eligible published rates would save another <b>{cash(summary.commitment)}</b>,
          bringing the bill to <b>{cash(summary.committed)}/month</b>. Negotiated rates are
          excluded.
        </p>
      </section>
    </aside>
  );
}

// Recharts requires numeric dollars, so only the bar lengths use floating point.
// The accessible amounts always use the same exact units as the headline.
function ContributionChart({
  contributions,
  cash,
}: {
  contributions: NonNullable<(Report | Snapshot)["summary"]>["contributions"];
  cash: (value: bigint) => string;
}) {
  const chart = contributions.map((contribution) => ({
    name: contribution.lever,
    value: Number(contribution.value) / Number(USD),
  }));

  return (
    <section className="panel editor breakdown-chart">
      <h2>
        <ChartNoAxesColumn size={19} />
        Technical savings
      </h2>
      <div className="plot">
        <div aria-hidden="true" className="plot-labels">
          {chart.map((item) => (
            <span key={item.name}>{item.name}</span>
          ))}
        </div>
        <div aria-hidden="true" className="relative min-w-0">
          {/* Size the bars from the label columns even when an exact dollar amount wraps. */}
          <div className="absolute inset-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={chart}
                layout="vertical"
                margin={{ left: 1, right: 1, top: 0, bottom: 0 }}
                accessibilityLayer={false}
              >
                <XAxis
                  type="number"
                  hide
                  domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]}
                />
                <YAxis type="category" dataKey="name" hide />
                <ReferenceLine x={0} stroke="#d1cbe9" />
                <Bar
                  dataKey="value"
                  fill="#7559eb"
                  radius={4}
                  barSize={11}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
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
      <a className="primary" href="#breakdown">
        See workload breakdown <ArrowDown size={16} />
      </a>
    </section>
  );
}
