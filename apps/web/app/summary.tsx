import { ArrowDown, ChartNoAxesColumn, TrendingDown } from "lucide-react";
import { BarChart, Bar, ResponsiveContainer, XAxis, YAxis, ReferenceLine } from "recharts";
import { USD, type Report, type Snapshot } from "@infarence/engine";
import { money, precision } from "./amounts";

// The bar lengths use approximate numeric dollars. The adjacent text always uses the exact bill.
export function Summary({
  report,
  children,
}: {
  report: Report | Snapshot;
  children: React.ReactNode;
}) {
  const s = report.summary;
  const digits = precision(report);
  const cash = (value: bigint) => money(value, digits);
  // Display only the known baseline when any row is missing a qualifying plan.
  if (!s) {
    return (
      <aside className="panel editor" role="status">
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
  const increase = s.saving < 0n;
  const chart = s.contributions.map((c) => ({
    name: c.lever,
    value: Number(c.value) / Number(USD),
  }));
  return (
    <aside id="estimate">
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
            Optimized bill<strong>{cash(s.optimized)}</strong>
          </div>
        </div>
        <div className="savings" role="status" aria-atomic="true">
          <span>{increase ? "Monthly increase" : "Monthly savings"}</span>
          <strong className={increase ? "loss" : ""}>
            {cash(increase ? -s.saving : s.saving)}
          </strong>
          <p>
            {cash(increase ? -s.annual : s.annual)} {increase ? "more" : "saved"} per year
          </p>
        </div>
        {/* Only confirmed results expose the sharing and contact actions. */}
        {children}
      </section>
      {/* Match every chart row with an accessible label and a signed dollar amount. */}
      <section className="panel editor breakdown-chart">
        <h2>
          <ChartNoAxesColumn size={19} />
          Technical savings
        </h2>
        <div className="plot">
          <div aria-hidden="true">
            {chart.map((item) => (
              <span key={item.name}>{item.name}</span>
            ))}
          </div>
          <div aria-hidden="true" className="min-w-0">
            <ResponsiveContainer width="100%" height={144} minWidth={0}>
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
          <div className="text-right">
            {s.contributions.map((c) => (
              <strong key={c.lever}>
                <span className="sr-only">{c.lever} </span>
                {cash(c.value)}
              </strong>
            ))}
          </div>
        </div>
        <a className="primary" href="#breakdown">
          See workload breakdown <ArrowDown size={16} />
        </a>
      </section>
      {/* The fictional commitment is optional and applies once to eligible list-price charges. */}
      <section className="offer">
        <h3>
          Meterline commitment <span>Optional</span>
        </h3>
        <p>
          20% off eligible published rates would save another <b>{cash(s.commitment)}</b>, bringing
          the bill to <b>{cash(s.committed)}/month</b>. Negotiated rates are excluded.
        </p>
      </section>
    </aside>
  );
}
