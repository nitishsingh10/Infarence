// Match exact catalog releases against comparable, dated evaluations and documented
// application model lists. Missing benchmark comparisons lower confidence ("Untested")
// rather than blocking eligible task-tier migrations.

import { benchmarkFor } from "./benchmarks.ts";
import type { Model } from "./catalog.ts";
import type { Task } from "./quality.ts";

export const strategies = [
  "Preserve current capability",
  "Balanced savings",
  "Maximum savings",
] as const;
export const applications = ["Direct API", "Antigravity", "Cursor", "Other app"] as const;
export type Application = (typeof applications)[number];
export type Strategy = (typeof strategies)[number];
export type Confidence = "Same model" | "Tested" | "Untested";
export const evidenceDate = "2026-12-24";

// These are intersections with our priced catalog. A listing is not a guarantee
// of account access or of the price charged by the editor's subscription.
const gemini = ["gemini-4-hydrogen", "gemini-4-neon", "gemini-4-carbon"];
const editors = {
  Antigravity: {
    source: "https://antigravity.google/docs/models/",
    models: gemini,
    note: "Check plan access for Neon and Carbon. Claude thinking variants are not priced as direct Claude API replacements.",
  },
  Cursor: {
    source: "https://cursor.com/docs/models",
    models: [
      ...gemini,
      "claude-haiku-5-5",
      "claude-sonnet-5-5",
      "claude-sonnet-5-6",
      "claude-opus-5-5",
      "claude-opus-5-6",
      "claude-fable-5-2",
      "gpt-6-luna",
      "gpt-6.2-sol",
      "gpt-6.3-astra",
    ],
    note: "Check your plan and administrator settings. Fable may require data retention approval.",
  },
};

/** Allow direct API migrations. For editors, unknown availability blocks new
 * destinations in every strategy. A current workload is still priced as entered. */
export function applicationSupport(application: Application, modelId: string) {
  if (application === "Direct API") {
    return { listed: true, note: "Direct API pricing. No editor restriction.", source: undefined };
  }
  if (application === "Other app") {
    return { listed: false, note: "Application compatibility is unverified.", source: undefined };
  }
  const editor = editors[application];
  const listed = editor.models.includes(modelId);
  return {
    listed,
    source: editor.source,
    note: listed
      ? "Listed for " + application + ". " + editor.note
      : "Unverified for " + application + " at this model and host.",
  };
}

// Balanced permits a small disclosed reduction. This is a product setting, not
// a confidence interval or a guarantee about an individual workload.
export const balancedDrop = 5;

function formatScore(score: number | undefined, scale: 10 | 100) {
  if (score === undefined) {
    return "unverified";
  }
  return (score / 100).toFixed(2) + (scale === 10 ? "/10" : "%");
}

/** Evaluate both full replacements and partial routes against the original model.
 * Task tiers govern eligibility; shared benchmarks confirm or bound score drops
 * and label uncompared pairs transparently as "Untested". */
export function capabilityCheck(
  task: Task,
  strategy: Strategy,
  application: Application,
  current: Model,
  candidate: Model,
) {
  const test = benchmarkFor(task, current.id, candidate.id);
  const before = test?.scores[current.id];
  const after = test?.scores[candidate.id];
  const delta = before === undefined || after === undefined ? null : after - before;
  const support = applicationSupport(application, candidate.id);
  const same = current.id === candidate.id;
  const confidence: Confidence = same ? "Same model" : delta !== null ? "Tested" : "Untested";
  // Five percent of the full scale is 500 hundredths of a percentage point
  // or 50 hundredths of a judge rating. Never round a delta before filtering.
  const allowedDrop = strategy === "Balanced savings" && test ? balancedDrop * test.scale : 0;
  let reason: string | null = null;
  if (!same && !support.listed) {
    reason = support.note;
  } else if (!same && strategy !== "Maximum savings" && delta !== null && delta < -allowedDrop) {
    const unit = test?.scale === 10 ? " points out of 10." : " percentage points.";
    reason = "Benchmark drop exceeds the allowed " + allowedDrop / 100 + unit;
  }

  let comparison = "Untested · No shared benchmark for this task.";
  if (test) {
    if (same) {
      comparison = "Tested · " + test.name + " · " + formatScore(before, test.scale);
    } else if (delta !== null) {
      const unit = test.scale === 10 ? "points" : "pp";
      const sign = delta > 0 ? "+" : "";
      comparison =
        "Tested · " +
        test.name +
        " · " +
        formatScore(before, test.scale) +
        " → " +
        formatScore(after, test.scale) +
        " (" +
        sign +
        (delta / 100).toFixed(2) +
        " " +
        unit +
        ")";
      if (delta < 0) {
        comparison += " · Lower benchmark score.";
      }
    } else {
      comparison =
        "Untested · " +
        test.name +
        " (" +
        formatScore(before, test.scale) +
        " → unverified) · Capability difference unknown.";
    }
  } else if (!same) {
    comparison = "Untested · No shared benchmark for both models on this task.";
  }

  return {
    reason,
    assessment: {
      confidence,
      comparison,
      benchmarkSource: test?.source,
      support: support.note,
      applicationSource: support.source,
      checkedOn: evidenceDate,
    },
  };
}
