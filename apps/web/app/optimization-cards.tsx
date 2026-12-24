// Shared presentation components for recommendation banners, animated optimization stage
// diagrams and always-visible top-3 suggested model cards across live and saved reports.

import { CheckCircle2, Sparkles, TriangleAlert } from "lucide-react";
import { AnimatedContent, ShinyText, SpotlightCard } from "./reactbits";

export type FlowNode = {
  label: string;
  amount: bigint;
};

export type SuggestedCardItem = {
  id: string;
  provider: string;
  name: string;
  total: bigint | null;
  tier: string;
  batchesText: string;
  detailBadge: string;
  confidence?: "Same model" | "Tested" | "Untested";
  eligible: boolean;
  rejectionReason?: string | null;
  isWinner: boolean;
};

/** Animated pipeline diagram visualizing how each stage shifts the monthly workload cost. */
export function OptimizationDiagram({
  nodes,
  cash,
}: {
  nodes: readonly FlowNode[];
  cash: (value: bigint) => string;
}) {
  const peak = nodes.reduce((max, node) => (node.amount > max ? node.amount : max), 1n);
  const hasNegativeStep = nodes.some(
    (node, idx) => idx > 0 && node.amount > nodes[idx - 1]!.amount,
  );

  return (
    <div className="flow-diagram" aria-label="Optimization stage flow">
      <div className="flow-track">
        {nodes.map((node, idx) => {
          const width = node.amount <= 0n ? 4 : Math.max(8, Number((node.amount * 100n) / peak));
          const changed = idx > 0 && node.amount < nodes[idx - 1]!.amount;
          const increased = idx > 0 && node.amount > nodes[idx - 1]!.amount;
          return (
            <div className="flow-step" key={node.label}>
              <div className="flow-node">
                <span className="flow-label">{node.label}</span>
                <strong className={changed ? "flow-drop" : increased ? "flow-up" : ""}>
                  {cash(node.amount)}
                </strong>
                <div className="flow-bar-track" aria-hidden="true">
                  <div
                    className={`flow-bar-fill ${changed ? "improved" : increased ? "increased" : ""}`}
                    style={{ width: `${width}%` }}
                  />
                </div>
              </div>
              {idx < nodes.length - 1 && (
                <svg
                  className="flow-connector"
                  viewBox="0 0 28 16"
                  width="28"
                  height="16"
                  aria-hidden="true"
                >
                  <line x1="2" y1="8" x2="22" y2="8" className="flow-line" />
                  <polyline points="18,4 23,8 18,12" className="flow-arrow" />
                </svg>
              )}
            </div>
          );
        })}
      </div>
      <p className="flow-caption">
        Step order: <b>1. Model switch/routing</b> → <b>2. Batching</b> → <b>3. Caching</b> (each
        step prices what remains so savings never double-count).
        {hasNegativeStep &&
          " A cost increase in one step reflects dropping an existing discount or higher mode cost to reach a cheaper net total."}
      </p>
    </div>
  );
}

/** High-contrast badge header and price delta inside each recommendation card. */
export function RecommendationHeader({
  badgeText,
  confidence,
  saving,
  blocked,
  cash,
}: {
  badgeText: string;
  confidence?: "Same model" | "Tested" | "Untested";
  saving?: bigint;
  blocked: boolean;
  cash: (value: bigint) => string;
}) {
  return (
    <div className="recommendation-head">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rec-badge">
          {blocked ? (
            <>
              <TriangleAlert size={14} />
              {badgeText}
            </>
          ) : (
            <>
              <CheckCircle2 size={14} />
              <ShinyText text={badgeText} />
            </>
          )}
        </span>
        {confidence && (
          <span
            className={`confidence-pill ${
              confidence === "Tested" ? "tested" : confidence === "Untested" ? "untested" : "same"
            }`}
          >
            {confidence}
          </span>
        )}
      </div>
      {saving !== undefined && (
        <span className={`rec-delta ${saving < 0n ? "loss" : ""}`}>
          {saving < 0n ? `+${cash(-saving)}/mo` : `${cash(saving)}/mo saved`}
        </span>
      )}
    </div>
  );
}

/** Always-visible top-3 suggested options grid (eligible + rejected fill) with comparison bars. */
export function SuggestedOptionCards({
  items,
  baselineTotal,
  subtitle,
  cash,
}: {
  items: readonly SuggestedCardItem[];
  baselineTotal: bigint;
  subtitle: string;
  cash: (value: bigint) => string;
}) {
  const maxCost = items.reduce(
    (max, item) => (item.total !== null && item.total > max ? item.total : max),
    baselineTotal || 1n,
  );

  return (
    <div className="suggested-options">
      <div className="suggested-header">
        <h4>
          <Sparkles size={15} />
          Suggested options
        </h4>
        <span>{subtitle}</span>
      </div>
      <div className="suggested-grid">
        {items.map((item, index) => {
          const delta = item.total !== null ? baselineTotal - item.total : null;
          const barWidth =
            item.total === null
              ? 100
              : item.total <= 0n
                ? 4
                : Math.max(8, Math.min(100, Number((item.total * 100n) / (maxCost || 1n))));
          return (
            <AnimatedContent key={item.id} delayMs={index * 55}>
              <SpotlightCard
                className={`suggested-card ${
                  item.isWinner ? "is-winner" : !item.eligible ? "is-rejected" : ""
                }`}
                spotlightColor="rgba(97, 66, 229, 0.10)"
              >
                <div className="suggested-top">
                  <span
                    className={`suggested-rank ${
                      item.isWinner ? "winner" : !item.eligible ? "rejected" : ""
                    }`}
                  >
                    {item.isWinner
                      ? "Recommended"
                      : item.eligible
                        ? `#${index + 1} option`
                        : "Not recommended"}
                  </span>
                  {delta !== null ? (
                    <span
                      className={
                        delta > 0n ? "delta-save" : delta < 0n ? "delta-cost" : "delta-even"
                      }
                    >
                      {delta > 0n
                        ? `Save ${cash(delta)}/mo`
                        : delta < 0n
                          ? `+${cash(-delta)}/mo`
                          : "Same spend"}
                    </span>
                  ) : (
                    <span className="delta-cost">Over limit</span>
                  )}
                </div>
                <div className="suggested-model">
                  <b>
                    {item.provider} · {item.name}
                  </b>
                  <strong>
                    {item.total !== null ? `${cash(item.total)}/mo` : "Exceeds limits"}
                  </strong>
                </div>
                <div className="suggested-bar-track" aria-hidden="true">
                  <div
                    className={`suggested-bar-fill ${
                      item.isWinner ? "winner" : !item.eligible ? "rejected" : ""
                    }`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
                <div className="suggested-pills">
                  <span>{item.tier}</span>
                  {item.confidence && <span>{item.confidence}</span>}
                  <span>{item.batchesText}</span>
                  <span>{item.detailBadge}</span>
                </div>
                {!item.eligible && item.rejectionReason && (
                  <p className="suggested-reason">{item.rejectionReason}</p>
                )}
              </SpotlightCard>
            </AnimatedContent>
          );
        })}
      </div>
    </div>
  );
}
