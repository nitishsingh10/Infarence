// Shared presentation components for recommendation banners, animated optimization stage
// diagrams, clickable suggested model cards/detail rows, and full option modal with charts.

import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Cpu,
  LayoutGrid,
  List,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  X,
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
  allocated?: bigint | null;
  batched?: bigint | null;
  total: bigint | null;
  requests?: number;
  batchesCount?: number;
  hitsCount?: number;
  savingRange?: { low: bigint; mid: bigint; high: bigint } | null;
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
  onlineInput?: number;
  onlineOutput?: number;
  batchInput?: number;
  batchOutput?: number;
  cacheRead?: number;
  cacheWrite?: number;
  cacheMin?: number;
  cacheLifetime?: string;
  maxInput?: number;
  maxOutput?: number;
  context?: number;
  modelNote?: string;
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

/** Suggested options showcase with top-3 summary, expandable catalog, Cards/Details toggle, and click-to-open full modal with charts. */
export function SuggestedOptionCards({
  items,
  baselineTotal,
  totalEligible,
  switchingOff = false,
  cash,
}: {
  items: readonly SuggestedCardItem[];
  baselineTotal: bigint;
  totalEligible: number;
  switchingOff?: boolean;
  cash: (value: bigint) => string;
}) {
  const [viewMode, setViewMode] = useState<"cards" | "details">("cards");
  const [showAll, setShowAll] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const selectedItem = selectedIndex !== null ? items[selectedIndex] : undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (selectedItem && dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [selectedItem]);

  const visibleItems = showAll ? items : items.slice(0, 3);
  const remainingCount = Math.max(0, items.length - 3);
  const eligibleShown = visibleItems.filter((item) => item.eligible).length;
  const maxCost = visibleItems.reduce(
    (max, item) => (item.total !== null && item.total > max ? item.total : max),
    baselineTotal || 1n,
  );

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
          <span className="ml-2">
            Showing {visibleItems.length} of {items.length} ({eligibleShown} of {totalEligible}{" "}
            eligible{switchingOff ? ", switching off" : ""})
          </span>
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

            return (
              <AnimatedContent key={item.id} delayMs={Math.min(index, 6) * 40}>
                <SpotlightCard
                  className={`suggested-card is-clickable ${
                    item.isWinner ? "is-winner" : !item.eligible ? "is-rejected" : ""
                  }`}
                  spotlightColor="rgba(97, 66, 229, 0.12)"
                >
                  <button
                    type="button"
                    className="suggested-card-trigger"
                    onClick={() => setSelectedIndex(index)}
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
                    <span className="suggested-open-hint">Open full charts & specs →</span>
                  </button>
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
                <div>
                  <button
                    type="button"
                    className="detail-modal-trigger"
                    onClick={() => setSelectedIndex(index)}
                  >
                    <BarChart3 size={14} />
                    Open graphs & model breakdown
                  </button>
                </div>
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

      {selectedItem && (
        <dialog
          ref={dialogRef}
          className="option-modal"
          aria-labelledby={titleId}
          onClose={() => setSelectedIndex(null)}
          onClick={(event) => {
            if (event.target === dialogRef.current) {
              setSelectedIndex(null);
            }
          }}
        >
          <OptionModalContent
            item={selectedItem}
            titleId={titleId}
            rank={selectedIndex!}
            baselineTotal={baselineTotal}
            cash={cash}
            close={() => setSelectedIndex(null)}
          />
        </dialog>
      )}
    </div>
  );
}

function OptionModalContent({
  item,
  titleId,
  rank,
  baselineTotal,
  cash,
  close,
}: {
  item: SuggestedCardItem;
  titleId: string;
  rank: number;
  baselineTotal: bigint;
  cash: (value: bigint) => string;
  close: () => void;
}) {
  const delta = item.total !== null ? baselineTotal - item.total : null;
  const annualDelta = delta !== null ? delta * 12n : null;
  const comparePeak =
    item.total !== null && item.total > baselineTotal ? item.total : baselineTotal || 1n;
  const baseWidth =
    baselineTotal <= 0n
      ? 4
      : Math.max(8, Math.min(100, Number((baselineTotal * 100n) / comparePeak)));
  const optWidth =
    item.total === null
      ? 100
      : item.total <= 0n
        ? 4
        : Math.max(8, Math.min(100, Number((item.total * 100n) / comparePeak)));
  const pctChange =
    item.total !== null && baselineTotal > 0n
      ? Number(((item.total - baselineTotal) * 1000n) / baselineTotal) / 10
      : null;

  const hasStages =
    item.allocated !== undefined &&
    item.allocated !== null &&
    item.batched !== undefined &&
    item.batched !== null &&
    item.total !== null;

  const stageContributions = hasStages
    ? [
        { label: "Model change", value: baselineTotal - item.allocated! },
        { label: "Batching", value: item.allocated! - item.batched! },
        { label: "Caching", value: item.batched! - item.total! },
      ]
    : [];
  const maxAbsStage = stageContributions.reduce((m, s) => {
    const abs = s.value < 0n ? -s.value : s.value;
    return abs > m ? abs : m;
  }, 1n);

  const reqs = item.requests ?? 0;
  const batches = item.batchesCount ?? 0;
  const onlineReqs = Math.max(0, reqs - batches);
  const hits = item.hitsCount ?? 0;
  const coldReqs = Math.max(0, reqs - hits);
  const batchPct = reqs > 0 ? Math.round((batches * 1000) / reqs) / 10 : 0;
  const hitPct = reqs > 0 ? Math.round((hits * 1000) / reqs) / 10 : 0;

  return (
    <div className="option-modal-shell">
      <div className="option-modal-head">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span
              className={`suggested-rank ${
                item.isWinner ? "winner" : !item.eligible ? "rejected" : ""
              }`}
            >
              {item.isWinner
                ? "Recommended"
                : item.eligible
                  ? `#${rank + 1} option`
                  : "Not recommended"}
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
            <span className="suggested-rank">{formatTierDelta(item.originalTier, item.tier)}</span>
          </div>
          <h3 id={titleId}>
            {item.provider} · {item.name}
          </h3>
          <code className="modal-model-id">{item.id}</code>
        </div>
        <button type="button" className="modal-close-btn" aria-label="Close modal" onClick={close}>
          <X size={18} />
        </button>
      </div>

      <div className="option-modal-body">
        {!item.eligible && item.rejectionReason && (
          <div className="modal-rejection-alert" role="alert">
            <TriangleAlert size={16} />
            <div>
              <b>Why this option is not recommended:</b> {item.rejectionReason}
            </div>
          </div>
        )}

        <div className="modal-kpi-grid">
          <div className="modal-kpi">
            <span>Current monthly bill</span>
            <strong>{cash(baselineTotal)}</strong>
          </div>
          <div className="modal-kpi">
            <span>Option monthly bill</span>
            <strong>{item.total !== null ? cash(item.total) : "Exceeds limits"}</strong>
          </div>
          <div className="modal-kpi">
            <span>Monthly difference</span>
            <strong className={delta === null ? "loss" : delta >= 0n ? "saved" : "loss"}>
              {delta === null
                ? "Unavailable"
                : delta >= 0n
                  ? `Save ${cash(delta)}/mo`
                  : `+${cash(-delta)}/mo`}
            </strong>
            {item.savingRange && item.savingRange.low !== item.savingRange.high && (
              <small>
                ±15% range: {cash(item.savingRange.low)} to {cash(item.savingRange.high)}/mo
              </small>
            )}
          </div>
          <div className="modal-kpi">
            <span>Annual impact</span>
            <strong
              className={annualDelta === null ? "loss" : annualDelta >= 0n ? "saved" : "loss"}
            >
              {annualDelta === null
                ? "Unavailable"
                : annualDelta >= 0n
                  ? `${cash(annualDelta)} saved/yr`
                  : `+${cash(-annualDelta)}/yr`}
            </strong>
          </div>
        </div>

        {hasStages && (
          <section className="modal-panel" aria-label="Cost trajectory graph">
            <h4>
              <BarChart3 size={16} />
              Optimization stage flow
            </h4>
            <OptimizationDiagram
              nodes={[
                { label: "Current", amount: baselineTotal },
                { label: "Model", amount: item.allocated! },
                { label: "Batch", amount: item.batched! },
                { label: "Cache", amount: item.total! },
              ]}
              cash={cash}
            />
          </section>
        )}

        <div className="modal-chart-grid">
          <section className="modal-panel" aria-label="Spend vs baseline graph">
            <h4>Spend vs baseline</h4>
            <div className="compare-bars">
              <div className="compare-row">
                <div className="compare-label">
                  <span>Current baseline</span>
                  <strong>{cash(baselineTotal)}</strong>
                </div>
                <div className="compare-bar-track">
                  <div className="compare-bar-fill base" style={{ width: `${baseWidth}%` }} />
                </div>
              </div>
              <div className="compare-row">
                <div className="compare-label">
                  <span>
                    {item.name}
                    {pctChange !== null && (
                      <em className={pctChange <= 0 ? "pct-down" : "pct-up"}>
                        {" "}
                        ({pctChange > 0 ? `+${pctChange.toFixed(1)}%` : `${pctChange.toFixed(1)}%`})
                      </em>
                    )}
                  </span>
                  <strong>{item.total !== null ? cash(item.total) : "Exceeds limits"}</strong>
                </div>
                <div className="compare-bar-track">
                  <div
                    className={`compare-bar-fill ${delta !== null && delta < 0n ? "loss" : "opt"}`}
                    style={{ width: `${optWidth}%` }}
                  />
                </div>
              </div>
            </div>

            {stageContributions.length > 0 && (
              <div className="stage-contrib-bars">
                <h5>Savings contribution by stage</h5>
                {stageContributions.map((stage) => {
                  const abs = stage.value < 0n ? -stage.value : stage.value;
                  const width =
                    abs === 0n ? 2 : Math.max(6, Math.min(100, Number((abs * 100n) / maxAbsStage)));
                  return (
                    <div className="stage-contrib-row" key={stage.label}>
                      <span>{stage.label}</span>
                      <div className="compare-bar-track">
                        <div
                          className={`compare-bar-fill ${stage.value < 0n ? "loss" : "stage"}`}
                          style={{ width: `${width}%` }}
                        />
                      </div>
                      <strong className={stage.value < 0n ? "delta-cost" : "delta-save"}>
                        {stage.value < 0n ? `-${cash(-stage.value)}` : cash(stage.value)}
                      </strong>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="modal-panel" aria-label="Traffic and cache mix graph">
            <h4>Traffic &amp; cache mix</h4>
            {reqs > 0 ? (
              <div className="mix-charts">
                <div className="mix-block">
                  <div className="compare-label">
                    <span>Execution mode ({batchPct}% batched)</span>
                    <span>
                      {batches.toLocaleString("en-US")} batch · {onlineReqs.toLocaleString("en-US")}{" "}
                      online
                    </span>
                  </div>
                  <div className="mix-bar-track">
                    <div
                      className="mix-bar-primary"
                      style={{ width: `${Math.max(0, Math.min(100, batchPct))}%` }}
                    />
                  </div>
                </div>
                <div className="mix-block">
                  <div className="compare-label">
                    <span>Prompt cache hits ({hitPct}%)</span>
                    <span>
                      {hits.toLocaleString("en-US")} hits · {coldReqs.toLocaleString("en-US")}{" "}
                      misses/cold
                    </span>
                  </div>
                  <div className="mix-bar-track">
                    <div
                      className="mix-bar-cache"
                      style={{ width: `${Math.max(0, Math.min(100, hitPct))}%` }}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <p className="caption">Request mix unavailable for capacity-excluded option.</p>
            )}
          </section>
        </div>

        <div className="modal-specs-grid">
          <section className="modal-panel">
            <h4>
              <ShieldCheck size={16} />
              Quality &amp; benchmarks
            </h4>
            <p className="modal-spec-copy">{item.comparison ?? "Tier comparison recorded."}</p>
            {(item.basis || item.judgment) && (
              <p className="modal-spec-copy">
                {item.basis && <b>{item.basis} · </b>}
                {item.judgment}
              </p>
            )}
            {item.support && <p className="modal-spec-copy">{item.support}</p>}
            <div className="suggested-detail-links mt-2">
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
              {item.checkedOn && <span>Checked {item.checkedOn}</span>}
            </div>
          </section>

          <section className="modal-panel">
            <h4>
              <Cpu size={16} />
              Rates &amp; limits
            </h4>
            {item.onlineInput !== undefined && item.onlineOutput !== undefined ? (
              <dl className="modal-rates-list">
                <div>
                  <dt>Online input / output</dt>
                  <dd>
                    ${item.onlineInput}/M · ${item.onlineOutput}/M
                  </dd>
                </div>
                <div>
                  <dt>Batch input / output</dt>
                  <dd>
                    {item.batchInput !== undefined && item.batchOutput !== undefined
                      ? `$${item.batchInput}/M · $${item.batchOutput}/M`
                      : "No discounted batch rate"}
                  </dd>
                </div>
                <div>
                  <dt>Prompt caching</dt>
                  <dd>
                    {item.cacheRead !== undefined && item.cacheWrite !== undefined
                      ? `Write $${item.cacheWrite}/M · Read $${item.cacheRead}/M (min ${item.cacheMin?.toLocaleString("en-US") ?? 0}, ${item.cacheLifetime})`
                      : "No verified cache policy"}
                  </dd>
                </div>
                {item.context !== undefined && (
                  <div>
                    <dt>Context / max output</dt>
                    <dd>
                      {item.context.toLocaleString("en-US")} ctx ·{" "}
                      {item.maxOutput?.toLocaleString("en-US")} max out
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="modal-spec-copy">
                Frozen report snapshot preserved with recorded totals and tier assessments.
              </p>
            )}
            {item.modelNote && <p className="modal-spec-copy">{item.modelNote}</p>}
            {item.ratesSource && (
              <div className="suggested-detail-links mt-2">
                <a href={item.ratesSource} target="_blank" rel="noreferrer">
                  Official rates <ArrowUpRight size={12} />
                </a>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
