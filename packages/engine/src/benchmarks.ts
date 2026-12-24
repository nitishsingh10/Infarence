// Dated evidence for the optimizer. Pin the score to the exact catalog release
// and evaluation. A result cannot be transferred to another host or model revision.
import type { Task } from "./quality.ts";

type Benchmark = {
  name: string;
  source: string;
  // Integer hundredths of the published unit, either a percentage or a rating
  // out of ten. Keep point estimates separate from ranks and confidence bounds.
  scale: 10 | 100;
  scores: Readonly<Record<string, number>>;
};

const benchmarks: Record<Task, readonly Benchmark[]> = {
  Chat: [
    {
      name: "Scale MultiChallenge · multi-turn conversation",
      source: "https://labs.scale.com/leaderboard/multichallenge",
      scale: 100,
      // Scale labels these runs "high" except for Flash-Lite, which has no mode label.
      scores: {
        "gemini-4-carbon": 8590,
        "gemini-4-hydrogen": 8060,
        "claude-fable-5-2": 8040,
        "gpt-6.2-sol": 7200,
        "claude-haiku-5-5": 6767,
        "gemini-3.1-flash-lite": 6061,
      },
    },
  ],
  // Fronset's quality column is a judge rating. Never use the price-adjusted
  // recommendation, lower confidence bound or a rating from the other task.
  "Classification / extraction": [
    {
      name: "Fronset · topic classification",
      source: "https://fronset.ai/benchmark/task/topic-section-assignment/",
      scale: 10,
      scores: {
        "gemini-4-neon": 851,
        "gpt-6.2-sol": 850,
        "gemini-4-hydrogen": 842,
        "gemini-4-carbon": 840,
      },
    },
    {
      name: "Fronset · atomic fact extraction",
      source: "https://fronset.ai/benchmark/task/atomic-fact-claim-extraction/",
      scale: 10,
      scores: {
        "gpt-6-luna": 768,
        "claude-opus-5-5": 661,
        "claude-haiku-5-5": 650,
      },
    },
  ],
  Summarisation: [
    {
      name: "Fronset · structured content summarisation",
      source: "https://fronset.ai/benchmark/task/structured-content-summarization/",
      scale: 10,
      scores: {
        "gpt-6-luna": 855,
        "claude-haiku-5-5": 835,
        "gpt-6.2-sol": 832,
        "claude-sonnet-5-5": 828,
        "claude-opus-5-5": 794,
        "gemini-4-neon": 768,
        "gemini-4-hydrogen": 772,
        "gemini-4-carbon": 759,
      },
    },
  ],
  "RAG / Q&A": [
    {
      name: "FACTS Grounding · supplied documents only",
      source: "https://www.kaggle.com/facts-leaderboard",
      scale: 100,
      // Combined public and private Grounding score, not the overall FACTS suite.
      scores: {
        "gemini-4-neon": 8160,
        "gemini-4-hydrogen": 7870,
        "gpt-6.2-sol": 7800,
        "gemini-4-carbon": 7720,
        "gpt-6-luna": 7670,
      },
    },
  ],
  "Agentic / multi-step": [
    {
      scale: 100,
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
  ],
  // Code migration tests one aspect of programming. Never mix v1 and v1.1 results
  // or substitute the older DeepSeek Flash 1017 for the 1214 release.
  "Code generation": [
    {
      scale: 100,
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
  ],
};

/** Prefer a shared evaluation. If only one side has evidence, show that score
 * for context and leave the other side unverified on this particular test. */
export function benchmarkFor(task: Task, currentId: string, candidateId: string) {
  const tests = benchmarks[task];
  const current = tests.filter((test) => test.scores[currentId] !== undefined);
  return (
    current.find((test) => test.scores[candidateId] !== undefined) ??
    current[0] ??
    tests.find((test) => test.scores[candidateId] !== undefined)
  );
}
