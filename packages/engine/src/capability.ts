// Match exact catalog releases against comparable, dated evaluations and documented
// application model lists. No network requests or visitor-supplied scores enter pricing.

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
export const evidenceDate = "2026-12-24";

// Scores in hundredths of a percentage point. Compare only within one version
// and harness. A model-level result does not validate a separate quantized host.
type Benchmark = {
  name: string;
  source: string;
  scores: Readonly<Record<string, number>>;
};

const benchmarks: Partial<Record<Task, Benchmark>> = {
  "Agentic / multi-step": {
    name: "Terminal-Bench 4.1 · Mini-SWE-agent",
    source: "https://www.vals-ai.com/benchmarks/terminal-bench-4-1",
    scores: {
      "gpt-6.3-astra": 7172,
      "claude-fable-5-2": 6616,
      "gemini-4-carbon": 6414,
      "gemini-4-neon": 6364,
      "claude-sonnet-5-5": 6364,
      "claude-opus-5-5": 6212,
      "gpt-6.2-sol": 5808,
      "gemini-4-hydrogen": 5353,
      "deepseek-flash": 4495,
      "claude-haiku-5-5": 3586,
      "mistral-large-4-0": 2626,
    },
  },
  // Code migration tests one aspect of programming. Never mix v1 and v1.1 results
  // or substitute the older DeepSeek Flash 1017 for the 1214 release.
  "Code generation": {
    name: "Code Migration v1.1 · Pi",
    source: "https://www.vals-ai.com/benchmarks/code-migration-v1-1",
    scores: {
      "gpt-6.3-astra": 9183,
      "claude-sonnet-5-5": 8688,
      "claude-fable-5-2": 8327,
      "claude-opus-5-5": 8101,
      "claude-haiku-5-5": 5236,
      "deepseek-v4-pro": 5199,
      "gpt-6-luna": 4667,
    },
  },
};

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
      "claude-opus-5-5",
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

function percentage(score: number | undefined) {
  return score === undefined ? "unverified" : (score / 100).toFixed(2) + "%";
}

/** Evaluate both full replacements and partial routes against the original model.
 * Never infer equivalence from a shared editorial tier or a missing benchmark. */
export function capabilityCheck(
  task: Task,
  strategy: Strategy,
  application: Application,
  current: Model,
  candidate: Model,
) {
  const test = benchmarks[task];
  const before = test?.scores[current.id];
  const after = test?.scores[candidate.id];
  const delta = before === undefined || after === undefined ? null : after - before;
  const support = applicationSupport(application, candidate.id);
  const same = current.id === candidate.id;
  const policy = strategy === "Balanced savings" ? balancedDrop * 100 : 0;
  let reason: string | null = null;
  if (!same && !support.listed) {
    reason = support.note;
  } else if (!same && strategy !== "Maximum savings") {
    if (delta === null) {
      reason = "No comparable benchmark for both models on this task.";
    } else if (delta < -policy) {
      reason = "Benchmark drop exceeds the allowed " + policy / 100 + " percentage points.";
    }
  }

  let comparison = "No verified benchmark for this task.";
  if (test) {
    comparison = test.name + " · " + percentage(before);
    if (!same) {
      comparison += " → " + percentage(after);
      if (delta !== null) {
        comparison += " (" + (delta > 0 ? "+" : "") + (delta / 100).toFixed(2) + " pp)";
      }
    }
  }
  if (!same && delta === null) {
    comparison += " · Capability difference unknown.";
  } else if (!same && delta !== null && delta < 0) {
    comparison += " · Lower benchmark score.";
  }
  return {
    reason,
    assessment: {
      comparison,
      benchmarkSource: test?.source,
      support: support.note,
      applicationSource: support.source,
      checkedOn: evidenceDate,
    },
  };
}
