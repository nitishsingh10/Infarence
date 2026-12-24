// Explains estimator assumptions and catalog limitations in the home page help dialog.

"use client";

import { useEffect, useRef, useState } from "react";
import { CircleHelp, X } from "lucide-react";
import { catalogFreshness, checkedOn, flashAliases, models, resolveModel } from "@infarence/engine";

/** Client-checked catalog age and scheduled price change banner for the footer. */
export function CatalogFreshnessNote({ fallbackDate }: { fallbackDate: string }) {
  const [status, setStatus] = useState(() => ({
    checkedOn: fallbackDate,
    outdated: false,
    ageDays: 0,
    upcomingCount: 0,
  }));

  useEffect(() => {
    queueMicrotask(() => {
      const info = catalogFreshness();
      setStatus({
        checkedOn: info.checkedOn,
        outdated: info.outdated,
        ageDays: info.ageDays,
        upcomingCount: info.upcomingChanges.length,
      });
    });
  }, []);

  return (
    <span className={status.outdated ? "freshness-alert" : undefined}>
      {status.outdated
        ? `Outdated catalog (${status.ageDays}d since ${status.checkedOn}) · Verify rates`
        : `Rates checked ${status.checkedOn}${
            status.upcomingCount > 0 ? " · Scheduled Gemini update 2027-01-12" : ""
          }`}
    </span>
  );
}

// Native dialogs manage focus, Escape, and return to the triggering button.
export default function Guide() {
  // Source coverage notes from the same host records used to calculate the bill.
  const flash = resolveModel("DeepSeek", "deepseek-flash")!;
  const hostedFlash = models.find(
    (model) => model.provider === "Together AI" && model.family === flash.family,
  )!;
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button onClick={() => ref.current?.showModal()} aria-haspopup="dialog">
        <CircleHelp size={17} />
        How it works
      </button>
      <dialog ref={ref} aria-labelledby="guide">
        <div className="flex items-center justify-between">
          <h2 id="guide">How it works</h2>
          <button aria-label="Close" onClick={() => ref.current?.close()}>
            <X size={22} />
          </button>
        </div>
        {/* Explain the assumptions before the visitor changes the sample. */}
        <h3>Need a starting point?</h3>
        <p>
          Choose Guided estimate to work in sessions, chats or documents. Each activity uses example
          call sizes and an editable input share. Try half and double the text volume, then bring
          your selected scenario into the calculator. For a closer estimate, replace the examples
          with API usage from your provider.
        </p>
        <h3>1. Separate tasks</h3>
        <p>
          Count monthly API calls and average tokens per call. Tokens are pieces of text. A repeated
          instruction can form a reusable prefix. A live response needs immediate processing, while
          ticket tags can wait.
        </p>
        <h3>2. Set the quality floor</h3>
        <p>
          Cheapest allows supported models. Good enough requires general or better. Frontier
          requires our highest task rating. RAG means answering from retrieved documents. Agentic
          tasks use multiple steps or tools.
        </p>
        {/* Show what the evidence labels mean before the visitor compares options. */}
        <p>
          Infarence assigns the tiers. Provider guidance names a use case. A provider benchmark
          reports a test under specific conditions. Indirect evidence means we inferred a fit from
          related capabilities. Check your own examples before switching.
        </p>
        <p>
          Preserve current capability checks task tiers and avoids tested benchmark drops. Missing
          scores are labeled Untested instead of blocking eligible tiers. Scale MultiChallenge tests
          multi-turn chat. FACTS Grounding checks answers against supplied documents and leaves
          retrieval untested. Terminal-Bench 4.1 covers agent tasks and Code Migration v1.1 covers a
          subset of coding.
        </p>
        <p>
          Fronset uses AI judges to rate structured summaries, topic classification and fact
          extraction out of 10. Classification and extraction share a menu option, but we compare
          models only on the same test. Check that the named test fits your workload.
        </p>
        <p>
          Small score differences can fall within measurement uncertainty. Balanced savings allows a
          drop of up to 5 percentage points or 0.50 points on a ten-point rating. Maximum savings
          allows unknown or lower scores. All modes respect the task floor and restrict editor
          replacements to verified listings. Check account access before switching.
        </p>
        <h3>3. Compare the bills</h3>
        <p>
          We multiply volumes by separate input and output rates, then compare complete bills. The
          starting point is standard global text pricing unless you enter existing discounts. No
          regional premiums, taxes, tool fees or actual invoice data are included.
        </p>
        <p>
          Request shares round down. Cache reuse depends on exact prefixes and expiry. Check hit
          rates in provider logs. For DeepSeek, peak hours are 01–04 and 06–10 UTC on weekdays
          outside Chinese public holidays. Off-peak rates are half price.
        </p>
        <p>
          Annual savings assume twelve identical months. Meterline’s fictional 20% commitment is
          optional. No live traffic is redirected.
        </p>
        {/* Explain the coverage gap independently of which workload is open. */}
        <h3>DeepSeek coverage</h3>
        <p>
          <a href={flash.sources[0]} target="_blank" rel="noreferrer">
            DeepSeek’s direct API ↗
          </a>{" "}
          lists two distinct models, V4 Pro and V4.1 Flash. A third direct model could not be
          verified. Both <code>{flashAliases[0]}</code> and <code>{flashAliases[1]}</code> resolve
          to <code>{flash.id}</code> and share its price and quality tier.{" "}
          <a href={hostedFlash.sources[0]} target="_blank" rel="noreferrer">
            Together AI ↗
          </a>{" "}
          hosts Flash separately. We compare its hosting price and count the model once.
        </p>
        {/* Provide direct catalog references even when the chosen scenario has no eligible winner. */}
        <h3>Rates checked {checkedOn}</h3>
        {models.map((model) => (
          <p key={model.id}>
            <a href={model.sources[0]} target="_blank" rel="noreferrer">
              {model.provider} · {model.name} ↗
            </a>{" "}
            · ${model.online.input} in / ${model.online.output} out per million
          </p>
        ))}
      </dialog>
    </>
  );
}
