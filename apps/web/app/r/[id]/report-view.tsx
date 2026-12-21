"use client";

import { useState } from "react";
import { Copy, ArrowLeft, ArrowUpRight } from "lucide-react";
import type { Snapshot } from "@infarence/engine";
import { money, precision } from "../../amounts";
import { formatCount } from "../../display";
import { draft } from "../../drafts";
import Estimator from "../../estimator";
import Share from "../../share";
import { Summary } from "../../summary";

// Public pages never retrieve private labels or lead fields. Each editable copy uses new names.
export default function ReportView({ data, id }: { data: Snapshot; id: string }) {
  const [editing, setEditing] = useState(false);
  const digits = precision(data);
  const cash = (value: bigint) => money(value, digits);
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
          copy={data.analyses.map((a, index) =>
            draft({ ...a.inputs, name: "Workload " + (index + 1) }),
          )}
        />
      </>
    );
  }

  return (
    <>
      <div className="report-heading">
        <div>
          <h1>Saved cost report</h1>
          <p>
            USD · Rates checked {data.checkedOn} · {data.analyses.length} workload
            {data.analyses.length === 1 ? "" : "s"}
          </p>
        </div>
        <button onClick={() => setEditing(true)}>
          <Copy size={16} />
          Edit a copy
        </button>
      </div>
      <div className="cards saved-report grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.14fr_1fr]">
        {/* Put the headline first on phones and reuse the signed contribution chart. */}
        <Summary report={data}>
          <Share savedId={id} action={data.summary?.action ?? "report"} />
        </Summary>
        <section id="breakdown">
          <h2>Workload breakdown</h2>
          {data.analyses.map(
            (
              { inputs: r, baseline: b, winner: w, reason, alternatives, excluded, eligible },
              i,
            ) => (
              <article className="panel editor" key={i}>
                <h3>
                  Workload {i + 1} · {r.task}
                </h3>
                <p>
                  {b.model.provider} · {b.model.name} · {r.preference}
                </p>
                <p>
                  {formatCount(r.monthlyRequests)} monthly requests · {formatCount(r.inputTokens)}{" "}
                  input and {formatCount(r.outputTokens)} output tokens per request
                </p>
                {/* Render the saved allocation, including both destinations of a routing plan. */}
                <div className="recommendation">
                  <h4>
                    {!w
                      ? "No eligible plan"
                      : w.kind === "keep"
                        ? "Keep the current model"
                        : w.kind === "switch"
                          ? "Switch models"
                          : "Route easy requests"}
                  </h4>
                  <strong>
                    {cash(b.total)}
                    {w && " → " + cash(w.total)} / month
                  </strong>
                  {w && (
                    <p>
                      {cash(w.saving < 0n ? -w.saving : w.saving)}{" "}
                      {w.saving < 0n ? "increase" : "saved"} per month
                    </p>
                  )}
                  <p>{reason}</p>
                  {w?.parts.map((part) => (
                    <p key={part.model.id}>
                      <b>
                        {part.model.provider} · {part.model.name}
                      </b>
                      <br />
                      {formatCount(part.requests)} requests · {formatCount(part.batches)} batched ·{" "}
                      {formatCount(part.hits)} cache hits · {cash(part.total)}
                    </p>
                  ))}
                </div>
                {/* Historical decisions and sources stay tied to this report's catalog versions. */}
                <details>
                  <summary>Compare models · {eligible} eligible</summary>
                  {alternatives.map((o) => (
                    <div className="option" key={o.model.id}>
                      <b>
                        {o.model.provider} · {o.model.name} · {cash(o.total)}/mo
                      </b>
                      <p>
                        {o.tier} · {o.basis} · {formatCount(o.batches)} batched
                      </p>
                      <p>{o.judgment}</p>
                      {o.source && (
                        <a href={o.source} target="_blank" rel="noreferrer">
                          Quality evidence <ArrowUpRight size={14} />
                        </a>
                      )}
                    </div>
                  ))}
                  {excluded.length > 0 && (
                    <details>
                      <summary>Excluded options</summary>
                      {excluded.map((o) => (
                        <p key={o.model.id}>
                          {o.model.provider} · {o.model.name} — {o.reason}
                        </p>
                      ))}
                    </details>
                  )}
                </details>
                <details>
                  <summary>Inspect bill and assumptions</summary>
                  <p>
                    Current model ID <code>{r.model}</code> · {r.currentBatch}% already batched ·{" "}
                    {r.currentCache ? "Existing cache" : "No existing cache"} · {r.discount}%
                    existing discount
                  </p>
                  <p>
                    Repeated input {r.prefix}% · Online hits {r.onlineHit}% · Batch hits{" "}
                    {r.batchHit}% · Can wait {r.delay}% · Off-peak {r.offPeak}%
                  </p>
                  <p>
                    {r.allowSwitch ? "Full switch allowed" : "No full switch"} · {r.easy}% easy
                    share {r.confirmed ? "confirmed" : "excluded from savings"}
                  </p>
                  {w && (
                    <p>
                      After allocation {cash(w.allocated)} · After batch {cash(w.batched)} · After
                      cache {cash(w.total)}
                    </p>
                  )}
                  <p>
                    <a href={b.rates} target="_blank" rel="noreferrer">
                      Original rates <ArrowUpRight size={14} />
                    </a>
                  </p>
                  {w?.parts.map((part) => (
                    <p key={part.model.id}>
                      <a href={part.rates} target="_blank" rel="noreferrer">
                        {part.model.id} rates <ArrowUpRight size={14} />
                      </a>
                    </p>
                  ))}
                </details>
              </article>
            ),
          )}
        </section>
      </div>
      <footer>
        Engine {data.engineVersion} · Prices {data.pricingVersion} · Quality {data.qualityVersion}
      </footer>
    </>
  );
}
