import { ArrowUpRight, Pencil } from "lucide-react";
import {
  tiers,
  prefixTokens,
  type Analysis,
  type Group,
  type Report,
  type Plan,
} from "@infarence/engine";
import { formatCount } from "./display";
import { money, precision } from "./amounts";

// A destination's name always includes its actual host. Route percentages are rounded down to requests.
function change(plan: Plan) {
  const { model, requests } = plan.target;
  const destination = model.provider + " · " + model.name;
  if (plan.kind === "route") {
    return "Route " + formatCount(requests) + " requests to " + destination;
  }
  return (plan.kind === "switch" ? "Switch to " : "Keep ") + destination;
}

// Display a complete group as disjoint token categories. Each rate uses the same million-token unit.
function Arithmetic({ group: g }: { group: Group }) {
  const term = (tokens: number, rate: number) =>
    formatCount(tokens) + " × $" + Number(rate.toFixed(6)) + "/M";
  return (
    <p className="math">
      <b>
        {g.batch ? "Batch" : "Online"} · {formatCount(g.requests)} requests
      </b>
      <span>
        Input {term(g.ordinary, g.inputRate)} · Output {term(g.output, g.outputRate)}
      </span>
      {g.prefix > 0 && (
        <span>
          Writes {term(g.writes, g.writeRate)} · Reads {term(g.reads, g.readRate)} (
          {formatCount(g.hits)} hits)
        </span>
      )}
      {g.offPeakSaving > 0n && <span>Off-peak reduction {money(g.offPeakSaving)}</span>}
      <span>Subtotal {money(g.total)} before negotiated discounts</span>
    </p>
  );
}

// Show applicable limits, rates and evidence rather than a generic savings claim.
function Destination({ bill }: { bill: Analysis["baseline"] }) {
  const { model } = bill;
  return (
    <div className="destination">
      <b>
        {model.provider} · {model.name}
      </b>{" "}
      <code>{model.id}</code>
      {bill.groups.map((g) => (
        <Arithmetic group={g} key={String(g.batch)} />
      ))}
      {bill.discount > 0 && (
        <p>
          Existing {bill.discount}% discount subtracts {money(bill.discountAmount)}.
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
        {model.sources.map((link, i) => (
          <a key={link} target="_blank" rel="noreferrer" href={link}>
            {i === 0 ? "Pricing source" : "Rules " + i}
            <ArrowUpRight size={13} />
          </a>
        ))}
      </p>
    </div>
  );
}

// Explain why a seemingly cheaper feature was skipped on each winning destination.
function constraints(a: Analysis, bill: Analysis["baseline"]) {
  const { row } = a;
  const { model, batches } = bill;
  const notes = [];
  if (!row.delay) {
    notes.push("All requests need an immediate response.");
  } else if (!model.batch) {
    notes.push("No verified discounted batch rate.");
  }
  // When the recommendation already explains a batch reversal, avoid a second generic message.
  else if (!batches && !(a.winner?.kind === "keep" && a.baseline.batches > 0)) {
    notes.push("Batching did not reduce the final bill or no full request qualified.");
  }
  if (!row.prefix) {
    notes.push("No repeated input.");
  } else if (!model.cache) {
    notes.push("Cache terms could not be verified.");
  } else if (!prefixTokens(row, model)) {
    notes.push("Repeated prefix below " + formatCount(model.cache.minimum) + " tokens.");
  } else if (!bill.groups.some((g) => g.reads)) {
    notes.push(
      bill.penalty
        ? "Writes would cost more than reuse saves."
        : "No cheaper warm hits under this split and hit rate.",
    );
  }
  return notes.join(" ");
}

// Rank entire workloads on equivalent terms. Cautious mode keeps replacement prices informational.
function Options({ a }: { a: Analysis }) {
  const count = a.alternatives.length;
  return (
    <details>
      <summary>Compare models · {count} eligible</summary>
      <p>
        Showing {Math.min(count, 3)} of {count} distinct full-workload options.{" "}
        {a.row.allowSwitch ? "" : "Switching is disabled. Replacements are for comparison only."}{" "}
        Hosted variants count once.
      </p>
      {a.alternatives.slice(0, 3).map((p) => (
        <div className="option" key={p.target.model.id}>
          <div className="flex flex-wrap justify-between gap-2">
            <b>
              {p.target.model.provider} · {p.target.model.name}
            </b>
            <strong>{money(p.total)}/mo</strong>
          </div>
          <p>
            {tiers[p.proof.level]} for {a.row.task} ·{" "}
            {p.target.batches ? formatCount(p.target.batches) + " batched" : "Online only"} ·{" "}
            {p.kind === "keep" ? "No migration" : "Requires migration"}
          </p>
          {/* Describe the source separately from our tier so a proxy cannot look like a measured score. */}
          <p>
            <b>{p.proof.basis}</b> · {p.proof.judgment}
          </p>
          <a href={p.proof.source} target="_blank" rel="noreferrer">
            Quality evidence <ArrowUpRight size={13} />
          </a>
          <a className="ml-4" href={p.target.model.sources[0]} target="_blank" rel="noreferrer">
            Rates <ArrowUpRight size={13} />
          </a>
        </div>
      ))}
      <details>
        <summary>Eligibility by host</summary>
        {a.checks.map((c) => (
          <details key={c.model.id}>
            <summary>
              {c.model.provider} · {c.model.name} — {c.reason ?? "Eligible"}
            </summary>
            <p>
              {tiers[c.proof.level]} for {a.row.task} · {c.proof.basis}
            </p>
            <p>{c.proof.judgment}</p>
            {c.proof.source && (
              <a href={c.proof.source} target="_blank" rel="noreferrer">
                View source <ArrowUpRight size={13} />
              </a>
            )}
          </details>
        ))}
      </details>
    </details>
  );
}

// The four successive bills mirror the exact order used by the engine.
function Audit({ a, digits }: { a: Analysis; digits: number }) {
  const w = a.winner;
  const cash = (value: bigint) => money(value, digits);
  return (
    <details>
      <summary>Inspect bill and assumptions</summary>
      <p>
        Each change uses the previous bill. Allocations use the same token lengths and delay share.
        Split different request types into separate rows.
      </p>
      {w && (
        <div className="stages">
          <span>
            Current <b>{cash(a.baseline.total)}</b>
          </span>
          <span>
            After allocation <b>{cash(w.allocated)}</b>
          </span>
          <span>
            After batch <b>{cash(w.batched)}</b>
          </span>
          <span>
            After cache <b>{cash(w.total)}</b>
          </span>
        </div>
      )}
      <p>
        Online hits {a.row.onlineHit}% · Batch hits {a.row.batchHit}% · Repeated prefix{" "}
        {a.row.prefix}% · Can wait {a.row.delay}% · DeepSeek off-peak {a.row.offPeak}%.
      </p>
      {a.row.discount > 0 && w && w.kind !== "keep" && (
        <p>
          Moved traffic loses the original {a.row.discount}% discount. The baseline discount was{" "}
          {cash(a.baseline.discountAmount)}.
        </p>
      )}
      {/* Show the baseline even if there is no qualifying destination. */}
      <h4>Current charges</h4>
      {!a.row.currentBatch && !a.row.currentCache && !a.row.discount && (
        <p>Standard online text pricing with no existing discounts.</p>
      )}
      <Destination bill={a.baseline} />
      {w && (
        <>
          <h4>Proposed charges</h4>
          {w.parts.map((p) => (
            <Destination bill={p.best} key={p.best.model.id} />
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
}: {
  report: Report;
  edit: (index: number) => void;
}) {
  const digits = precision(report);
  const cash = (value: bigint) => money(value, digits);
  return (
    <section id="breakdown">
      <h2>Workload breakdown</h2>
      <p className="hint">
        Quality tiers are evidence-based judgments. Test representative requests and recount tokens
        on each candidate before migrating.
      </p>
      {report.analyses.map((a, index) => {
        const w = a.winner;
        return (
          <article className="panel editor" key={index}>
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h3>{a.row.name}</h3>
              <button onClick={() => edit(index)}>
                <Pencil size={14} />
                Edit workload
              </button>
            </div>
            <p>
              {a.original.model.provider} · {a.original.model.name} · {a.row.task} ·{" "}
              {a.row.preference}
            </p>
            {a.original.reason && <p className="error">Current model — {a.original.reason}</p>}
            <div className="recommendation">
              <h4>{w ? change(w) : "No eligible plan"}</h4>
              <strong>
                {cash(a.baseline.total)}{" "}
                {w && (
                  <>
                    → {cash(w.total)} / month ·{" "}
                    {w.saving < 0n ? cash(-w.saving) + " increase" : cash(w.saving) + " saved"}
                  </>
                )}
              </strong>
              <p>{a.reason}</p>
              {w?.parts.map(({ best }) => (
                <p key={best.model.id}>
                  {best.model.name} · {formatCount(best.batches)} batched ·{" "}
                  {formatCount(best.groups.reduce((n, g) => n + g.hits, 0))} cache hits.{" "}
                  {constraints(a, best)}
                </p>
              ))}
            </div>
            {/* A pilot never contributes to the headline without explicit confirmation. */}
            {a.pilot && (
              <p>
                Illustrative {a.row.easy}% routing pilot · {change(a.pilot)} for{" "}
                {cash(a.pilot.total)}/month. Excluded until confirmed.
              </p>
            )}
            <Options a={a} />
            <Audit a={a} digits={digits} />
          </article>
        );
      })}
    </section>
  );
}
