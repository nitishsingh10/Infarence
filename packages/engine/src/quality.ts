// Maps each model and task to a documented quality floor, independently of price.

// The tuple order follows this list. Zero explicitly withholds an unsupported recommendation.
export const tasks = [
  "Chat",
  "Classification / extraction",
  "Summarisation",
  "Code generation",
  "RAG / Q&A",
  "Agentic / multi-step",
] as const;

export type Task = (typeof tasks)[number];

export const preferences = [
  "Cheapest that works",
  "Good enough is fine",
  "Must stay frontier",
] as const;

export const tiers = ["Unverified", "Supported", "General", "Frontier"];
export const qualityVersion = "2026-12-24.3";

type Level = 0 | 1 | 2 | 3;

type Levels = readonly [Level, Level, Level, Level, Level, Level];

export type Assessment = Readonly<{
  levels: Levels;
  source: string;
  judgment: string;
  byTask?: Readonly<Partial<Record<Task, TaskEvidence>>>;
}>;

// Rubric for translating provider evidence to a task floor. These are editorial assessments.
const rubric: Record<Task, string> = {
  Chat: "Use instruction following and general conversation as proxies for dialogue.",
  "Classification / extraction":
    "Look for structured answers, extraction and targeted instruction following.",
  Summarisation: "Use writing and document understanding as proxies for faithful summaries.",
  "Code generation": "Prefer direct coding evidence over general reasoning.",
  "RAG / Q&A": "Consider factual knowledge and the ability to answer from supplied text.",
  "Agentic / multi-step": "Look for tool use and evidence of completing multi-step tasks.",
};
const open = "https://developers.openai.com/api/docs/models/";
const claude = "https://platform.claude.com/docs/en/models/overview";
const google = "https://ai.google.dev/gemini-api/docs/models/";
const mistral = "https://docs.mistral.ai/models/";
const deep = "https://api-docs.deepseek.com/updates/";

// Store evidence with each profile so a price change cannot change a quality judgment.
function assess(levels: Levels, source: string, judgment: string): Assessment {
  return { levels, source, judgment };
}

const modelProfiles: Readonly<Record<string, Assessment>> = {
  // Use flagship reasoning for the hardest tasks and reserve Luna for narrow transformations.
  "gpt-6.3-astra": assess(
    [3, 3, 3, 3, 3, 3],
    open + "gpt-6.3-astra",
    "Flagship research and coding model with iterative tool use. Strongest fit for " +
      "demanding instruction and synthesis work.",
  ),
  "gpt-6.2-sol": assess(
    [2, 2, 2, 2, 2, 2],
    open + "gpt-6.2-sol",
    "Balanced general model with subagents and tools. Treat as general until domain " +
      "evaluations justify more.",
  ),
  "gpt-6-luna": assess(
    [1, 2, 1, 1, 1, 0],
    open + "gpt-6-luna",
    "Optimized for focused high-volume requests. Stronger case for bounded extraction " +
      "than long independent workflows.",
  ),
  "gpt-5.4-mini-2026-03-17": assess(
    [2, 2, 2, 2, 2, 2],
    open + "gpt-5.4-mini",
    "High-volume general model with direct coding, computer use and subagent support. " +
      "Test complex tasks separately.",
  ),
  // Anthropic explicitly distinguishes high-volume extraction from general and long-running work.
  "claude-fable-5-2": assess(
    [3, 3, 3, 3, 3, 3],
    claude,
    "Provider recommends Fable for its hardest reasoning and sustained tool use. Use " +
      "as an upper tier for complex text tasks.",
  ),
  "claude-opus-5-6": assess(
    [3, 3, 3, 3, 3, 3],
    claude,
    "Current flagship Opus release with 1M context and adaptive thinking. Strongest fit for " +
      "sustained coding, knowledge work and tool use.",
  ),
  "claude-opus-5-5": assess(
    [3, 3, 3, 3, 3, 3],
    claude,
    "Strong knowledge work and long-running coding agent positioning support a high " +
      "floor for text and tool tasks.",
  ),
  "claude-sonnet-5-6": assess(
    [2, 2, 2, 2, 2, 2],
    claude,
    "Current Sonnet release with 1M context and adaptive thinking. Balanced fit across " +
      "general text, coding and tool workloads.",
  ),
  "claude-sonnet-5-5": assess(
    [2, 2, 2, 2, 2, 2],
    claude,
    "Balanced speed and intelligence with adaptive reasoning and tool access. General " +
      "fit across text workloads.",
  ),
  "claude-haiku-5-5": assess(
    [1, 2, 1, 1, 1, 1],
    claude,
    "Explicitly targeted at fast classification, extraction and routing. Keep " +
      "open-ended and multi-step work at entry level.",
  ),
  // Distinguish autonomous reasoning from everyday coding in the Gemini family.
  "gemini-4-carbon": assess(
    [3, 3, 3, 3, 3, 3],
    google + "gemini-4-carbon",
    "Google highlights factual accuracy, autonomous agents and advanced reasoning. " +
      "Strong fit for demanding document and coding work.",
  ),
  "gemini-4-neon": assess(
    [2, 2, 2, 3, 3, 2],
    google + "gemini-4-neon",
    "Frontier software engineering and knowledge work support the highest coding and " +
      "Q&A floors. Treat other uses as general.",
  ),
  "gemini-4-hydrogen": assess(
    [2, 2, 2, 2, 2, 2],
    google + "gemini-4-hydrogen",
    "Everyday coding and agent workflows support a general rating. Benchmark harder " +
      "tasks before rollout.",
  ),
  // Google specifically identifies simple extraction and high-volume agent workflows.
  "gemini-3.1-flash-lite": assess(
    [1, 2, 1, 0, 1, 1],
    google + "gemini-3.1-flash-lite",
    "Designed for simple extraction and high-frequency lightweight tasks. Use a low " +
      "floor for open-ended steps and withhold coding advice.",
  ),
  // Mistral documents structured output, chat, document Q&A and tools on these model cards.
  "mistral-large-4-0": assess(
    [2, 2, 2, 2, 2, 2],
    mistral + "mistral-large-4-0",
    "Multilingual hybrid reasoning and specialist domain performance support general " +
      "use. Domain results may not transfer.",
  ),
  "mistral-small-4-0-26-03": assess(
    [2, 2, 2, 2, 2, 1],
    mistral + "mistral-small-4-0-26-03",
    "Combines instruction, reasoning and Devstral capabilities. Less evidence for " +
      "sustained autonomous work.",
  ),
  "ministral-3-3b-25-12": assess(
    [1, 1, 1, 0, 1, 0],
    mistral + "ministral-3-3b-25-12",
    "Compact edge model with chat, structured answers and document Q&A. Withhold " +
      "coding and autonomous recommendations.",
  ),
  // FP4 hosting changes price and may change behavior. Do not create an extra quality tier.
  "deepseek-v4-pro": assess(
    [2, 2, 2, 2, 2, 2],
    deep,
    "V4 Pro release emphasizes production agents and coding. General text ratings rely " +
      "on its instruction and reasoning capabilities.",
  ),
  "deepseek-flash": assess(
    [2, 2, 2, 2, 2, 2],
    deep,
    "The December Flash update reports gains on coding agents and hard tasks. Treat as " +
      "general given harness and effort sensitivity.",
  ),
  "deepseek-ai/DeepSeek-V4.1-Flash-1214": assess(
    [2, 2, 2, 2, 2, 2],
    deep,
    "Same Flash release on Together in FP4. Recheck extraction and agent performance " +
      "on this hosted variant.",
  ),
  "moonshotai/Kimi-K3.1-Pro": assess(
    [2, 2, 2, 2, 2, 2],
    "https://huggingface.co/moonshotai/Kimi-K3.1-Pro",
    "Long-horizon coding and research model. Use general ratings pending checks on the " +
      "hosted quantization.",
  ),
  "Qwen/Qwen3.5-9B": assess(
    [1, 1, 1, 1, 1, 1],
    "https://huggingface.co/Qwen/Qwen3.5-9B",
    "Compact instruction and reasoning model with tool support. Restrict to " +
      "entry-level tasks pending local evaluation.",
  ),
};

// Record task-specific support separately from the editorial tier. A model card alone
// does not establish a measured result on another task or on a differently hosted variant.
type TaskEvidence = Readonly<{
  basis: "Provider guidance" | "Provider benchmark";
  source: string;
  rationale: string;
}>;
const selection = "https://developers.openai.com/api/docs/guides/model-selection";
const taskEvidence: Readonly<Record<string, Partial<Record<Task, TaskEvidence>>>> = {
  // OpenAI names these uses explicitly in the model selection guide.
  "gpt-6-luna": {
    "Classification / extraction": {
      basis: "Provider guidance",
      source: selection,
      rationale:
        "OpenAI recommends Luna for field extraction and routine triage. We rate it " +
        "General for clear labels. Test ambiguous or overlapping categories separately.",
    },
  },
  "gpt-6.2-sol": {
    "Code generation": {
      basis: "Provider guidance",
      source: selection,
      rationale:
        "OpenAI recommends Sol for everyday coding and testing. We use General for routine " +
        "changes and reserve Frontier for more complex engineering.",
    },
    "Agentic / multi-step": {
      basis: "Provider guidance",
      source: selection,
      rationale:
        "OpenAI describes workflows across multiple apps. We use General because long " +
        "autonomous runs need separate evaluation.",
    },
  },
  "gpt-6.3-astra": {
    "Code generation": {
      basis: "Provider guidance",
      source: selection,
      rationale:
        "OpenAI recommends Astra for cross-service debugging and complex implementation. " +
        "Those demands support our Frontier coding tier.",
    },
  },
  // Anthropic separates latency-sensitive classification from longer independent workflows.
  "claude-haiku-5-5": {
    "Classification / extraction": {
      basis: "Provider guidance",
      source: claude,
      rationale:
        "Anthropic specifically recommends Haiku for classification, extraction and " +
        "routing. We use General for routine labels and recommend testing rare cases.",
    },
  },
  "claude-fable-5-2": {
    "Agentic / multi-step": {
      basis: "Provider guidance",
      source: claude,
      rationale:
        "Anthropic recommends Fable for demanding reasoning over long sequences of " +
        "actions. We use Frontier for that task.",
    },
  },
  "claude-opus-5-6": {
    "Agentic / multi-step": {
      basis: "Provider guidance",
      source: claude,
      rationale:
        "Anthropic positions Opus 5.6 for sustained coding, research and tool workflows " +
        "with adaptive thinking. This supports our Frontier rating for multi-step work.",
    },
  },
  "claude-opus-5-5": {
    "Agentic / multi-step": {
      basis: "Provider guidance",
      source: claude,
      rationale:
        "Anthropic positions Opus for sustained coding and knowledge work with tools. This " +
        "supports our Frontier rating for multi-step work.",
    },
  },
  // Google's description supports simple extraction without establishing accuracy on complex inputs.
  "gemini-3.1-flash-lite": {
    "Classification / extraction": {
      basis: "Provider guidance",
      source: google + "gemini-3.1-flash-lite",
      rationale:
        "Google names simple extraction as a high-volume use case. We use General for " +
        "predictable fields and recommend testing messy documents.",
    },
  },
  // The scope of the benchmark is deliberately narrow. Do not transfer it to Together AI.
  "deepseek-flash": {
    "Agentic / multi-step": {
      basis: "Provider benchmark",
      source: deep,
      rationale:
        "DeepSeek reports 83.3 on the OSWorld V2.1 offline subset of 82 tasks for Flash " +
        "1214. We use General because that subset does not establish reliability on an " +
        "entire production workflow.",
    },
  },
};

// Keep task evidence inside the catalog so copied versions produce the same explanation.
export const quality: Readonly<Record<string, Assessment>> = Object.fromEntries(
  Object.entries(modelProfiles).map(([id, profile]) => [
    id,
    { ...profile, byTask: taskEvidence[id] },
  ]),
);

// A missing or withheld rating cannot pass a quality floor. Indirect evidence stays labeled.
export function evidence(id: string, task: Task, profiles = quality) {
  const profile = profiles[id];
  // Tuple positions follow the public task list. Zero withholds unsupported recommendations.
  const level = profile?.levels[tasks.indexOf(task)] ?? 0;
  const taskSource = profile?.byTask?.[task];

  if (!level) {
    return {
      level,
      source: profile?.source,
      basis: "Unverified",
      judgment: "Insufficient evidence for this task. Excluded from recommendations.",
    };
  }

  return {
    level,
    source: taskSource?.source ?? profile?.source,
    basis: taskSource?.basis ?? "Indirect evidence",
    judgment: taskSource?.rationale ?? [rubric[task], profile?.judgment].join(" "),
  };
}
