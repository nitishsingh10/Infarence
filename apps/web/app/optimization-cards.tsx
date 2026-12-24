// Shared presentation components for recommendation banners, animated optimization stage
// diagrams and interactive suggested model cards/detail views across live and saved reports.

import { useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  LayoutGrid,
  List,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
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
  originalTier?: string;
  batchesText: string;
  detailBadge: string;
  confidence?: "Same model" | "Tested" | "Untested";
  eligible: boolean;
  rejectionReason?: string | null;
  isWinner: boolean;
  comparison?: string;
  support?: string;
  basis?: string;
  judgment?: string;
  benchmarkSource?: string;
  applicationSource?: string;
  qualitySource?: string;
  ratesSource?: string;
  checkedOn?: string;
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

function formatTierDelta(originalTier: string | undefined, optionTier: string) {
  if (!originalTier) {
    return optionTier;
  }
  if (originalTier === optionTier) {
    return `${optionTier} (same tier)`;
  }
  return `${originalTier} → ${optionTier}`;
}

/** Suggested options showcase with top-3 summary, expandable full catalog, per-card details and Cards/Details toggle. */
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
  const [viewMode, setViewMode] = useState<"cards" | "details">("cards");
  const [showAll, setShowAll] = useState(false);
  const [expandedCards, setExpandedCards] = useState<Readonly<Record<string, boolean>>>({});

  const visibleItems = showAll ? items : items.slice(0, 3);
  const remainingCount = Math.max(0, items.length - 3);
  const maxCost = visibleItems.reduce(
    (max, item) => (item.total !== null && item.total > max ? item.total : max),
    baselineTotal || 1n,
  );

  function toggleCardDetails(id: string) {
    setExpandedCards((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function renderOptionDetails(item: SuggestedCardItem) {
    return (
      <div className="suggested-card-details">
        {item.comparison && <p>{item.comparison}</p>}
        {(item.basis || item.judgment) && (
          <p>
            {item.basis && <b>{item.basis}</b>}
            {item.basis && item.judgment ? " · " : ""}
            {item.judgment}
          </p>
        )}
        {item.support && <p>{item.support}</p>}
        <div className="suggested-detail-links">
          {item.benchmarkSource && (
            <a href={item.benchmarkSource} target="_blank" rel="noreferrer">
              Benchmark <ArrowUpRight size={12} />
            </a>
          )}
          {item.qualitySource && (
            <a href={item.qualitySource} target="_blank" rel="noreferrer">
              Quality evidence <ArrowUpRight size={12} />
            </a>
          )}
          {item.applicationSource && (
            <a href={item.applicationSource} target="_blank" rel="noreferrer">
              App models <ArrowUpRight size={12} />
            </a>
          )}
          {item.ratesSource && (
            <a href={item.ratesSource} target="_blank" rel="noreferrer">
              Rates <ArrowUpRight size={12} />
            </a>
          )}
          {item.checkedOn && <span>Checked {item.checkedOn}</span>}
        </div>
      </div>
    );
  }

  return (
    <div className="suggested-options">
      <div className="suggested-header">
        <div>
          <h4>
            <Sparkles size={15} />
            Suggested options
          </h4>
          <span className="ml-2">{subtitle}</span>
        </div>
        <div className="suggested-controls">
          <div className="view-switch" role="group" aria-label="Suggested options view">
            <button
              type="button"
              className={viewMode === "cards" ? "active" : ""}
              aria-pressed={viewMode === "cards"}
              onClick={() => setViewMode("cards")}
            >
              <LayoutGrid size={13} />
              Cards
            </button>
            <button
              type="button"
              className={viewMode === "details" ? "active" : ""}
              aria-pressed={viewMode === "details"}
              onClick={() => setViewMode("details")}
            >
              <List size={13} />
              Details
            </button>
          </div>
        </div>
      </div>

      {viewMode === "cards" ? (
        <div className="suggested-grid">
          {visibleItems.map((item, index) => {
            const delta = item.total !== null ? baselineTotal - item.total : null;
            const barWidth =
              item.total === null
                ? 100
                : item.total <= 0n
                  ? 4
                  : Math.max(8, Math.min(100, Number((item.total * 100n) / (maxCost || 1n))));
            const hasDetails = Boolean(item.comparison || item.judgment || item.support);
            const open = !!expandedCards[item.id];

            return (
              <AnimatedContent key={item.id} delayMs={Math.min(index, 6) * 40}>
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
                    <span>{formatTierDelta(item.originalTier, item.tier)}</span>
                    {item.confidence && <span>{item.confidence}</span>}
                    <span>{item.batchesText}</span>
                    <span>{item.detailBadge}</span>
                  </div>
                  {!item.eligible && item.rejectionReason && (
                    <p className="suggested-reason">{item.rejectionReason}</p>
                  )}
                  {hasDetails && (
                    <button
                      type="button"
                      className="card-details-btn"
                      aria-expanded={open}
                      onClick={() => toggleCardDetails(item.id)}
                    >
                      {open ? "Hide details" : "View details"}
                      <ChevronDown size={13} className={open ? "rotate-180" : ""} />
                    </button>
                  )}
                  {open && renderOptionDetails(item)}
                </SpotlightCard>
              </AnimatedContent>
            );
          })}
        </div>
      ) : (
        <div className="suggested-details-list">
          {visibleItems.map((item, index) => {
            const delta = item.total !== null ? baselineTotal - item.total : null;
            return (
              <div
                key={item.id}
                className={`suggested-detail-row ${
                  item.isWinner ? "is-winner" : !item.eligible ? "is-rejected" : ""
                }`}
              >
                <div className="suggested-detail-top">
                  <div className="flex flex-wrap items-center gap-2">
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
                    <b>
                      {item.provider} · {item.name}
                    </b>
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
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>
                      {item.total !== null ? `${cash(item.total)}/mo` : "Exceeds limits"}
                    </strong>
                    {delta !== null && (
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
                    )}
                  </div>
                </div>
                <div className="suggested-pills">
                  <span>Quality: {formatTierDelta(item.originalTier, item.tier)}</span>
                  <span>{item.batchesText}</span>
                  <span>{item.detailBadge}</span>
                </div>
                {!item.eligible && item.rejectionReason && (
                  <p className="suggested-reason">Why not recommended: {item.rejectionReason}</p>
                )}
                {renderOptionDetails(item)}
              </div>
            );
          })}
        </div>
      )}

      {remainingCount > 0 && (
        <button
          type="button"
          className="suggested-more-btn"
          onClick={() => setShowAll((prev) => !prev)}
        >
          {showAll ? "Show top 3 options" : `View other suggested options (${remainingCount} more)`}
        </button>
      )}
    </div>
  );
}
