// Stores billable model versions, rate schedules and provider-specific cache constraints.

import { price } from "./pricing.ts";

// Every monetary rate is USD per million text tokens. Null means no verified saving.
export const catalogVersion = "2026-12-19.3";
export const checkedOn = "2026-12-19";

export type Rates = Readonly<{ input: number; output: number }>;

export type Cache = Readonly<{
  minimum: number;
  step: number;
  read: number;
  write: number;
  storagePerMillionHour: number;
  lifetime: string;
  batchCompatible: boolean;
  coldRequests: number;
}>;

// Model IDs are unique across these hosts. A shared family prevents duplicate comparisons.
export type Model = Readonly<{
  provider: string;
  id: string;
  name: string;
  family: string;
  small: boolean;
  context: number;
  maxInput: number;
  maxOutput: number;
  online: Rates;
  batch: Rates | null;
  cache: Cache | null;
  // Known read rates are retained as evidence even when eligibility cannot be priced.
  unverifiedCache?: {
    read: number;
    batchRead?: number;
    storagePerMillionHour?: number;
    batchStoragePerMillionHour?: number;
  };
  note: string;
  sources: readonly string[];
  long?: { above: number; inputFactor: number; outputFactor: number };
  offPeak?: number;
}>;
const open = "https://developers.openai.com/api/docs/";
const claude = "https://platform.claude.com/docs/en/";
const google = "https://ai.google.dev/gemini-api/docs/";
const mistral = "https://docs.mistral.ai/";
const deep = "https://api-docs.deepseek.com/";
const together = "https://docs.together.ai/docs/";

// Only use the half-price schedule on hosts that publish it for both token types.
function halfPriceBatch(input: number, output: number) {
  return { online: { input, output }, batch: { input: input / 2, output: output / 2 } };
}

// Model the default retention option and one reusable, exact text prefix.
function cachePolicy(
  minimum: number,
  read: number,
  write: number,
  lifetime: string,
  batchCompatible = true,
): Cache {
  return {
    minimum,
    read,
    write,
    lifetime,
    batchCompatible,
    step: 1,
    storagePerMillionHour: 0,
    coldRequests: 1,
  };
}

// Responses API with explicit breakpoints avoids writing the changing suffix.
function gpt(id: string, name: string, input: number, read: number, small = false): Model {
  return {
    provider: "OpenAI",
    id,
    name,
    family: id,
    small,
    context: 1050000,
    maxInput: 922000,
    maxOutput: 128000,
    ...halfPriceBatch(input, input * 5),
    long: { above: 272000, inputFactor: 2, outputFactor: 1.5 },
    cache: cachePolicy(1024, read, input * 1.25, "30 min"),
    note: "Explicit prefix breakpoint, standard processing. Long rates apply to the entire request.",
    sources: [
      open + "models/" + id,
      open + "pricing?pricing=batch",
      open + "guides/prompt-caching",
    ],
  };
}

// Claude's short-lived writes cost 1.25 times input. Haiku changes bands independently.
function anthropic(id: string, name: string, input: number, read: number, small = false): Model {
  return {
    provider: "Anthropic",
    id,
    name,
    family: id,
    small,
    context: 1000000,
    maxInput: 1000000,
    maxOutput: 128000,
    ...halfPriceBatch(input, input * 5),
    cache: cachePolicy(512, read, input * 1.25, "5 min"),
    long: small ? { above: 100000, inputFactor: 5, outputFactor: 5 } : undefined,
    note: "Five-minute cache. Verify token counts after switching tokenizers.",
    sources: [
      claude + "about-claude/pricing",
      claude + "models/overview",
      claude + "build-with-claude/prompt-caching",
    ],
  };
}

// Standard synchronous output cap, implicit caching only. Future pricing changes are excluded.
function gemini(name: string, input: number, small = false): Model {
  const id = "gemini-4-" + name.toLowerCase();
  return {
    provider: "Google",
    id,
    name: "Gemini " + name,
    family: id,
    small,
    context: 1048576,
    maxInput: 1048576,
    maxOutput: 65536,
    ...halfPriceBatch(input, input * 5),
    cache: cachePolicy(4096, input / 20, input, "Implicit, up to 24 h in RAM, best effort"),
    note: "Default output limit. Implicit caching only. Recheck before the January 12, 2027 pricing change.",
    sources: [google + "pricing", google + "models/" + id, google + "caching"],
  };
}

// The chat API constrains input plus output together. Round abbreviated context figures down.
function mistralModel(
  id: string,
  name: string,
  input: number,
  output: number,
  small = false,
): Model {
  const large = id === "mistral-large-4-0";
  const context = large ? 1000000 : 256000;
  return {
    provider: "Mistral",
    id,
    name,
    family: id,
    small,
    context,
    maxInput: context,
    maxOutput: context,
    ...halfPriceBatch(input, output),
    cache: large ? { ...cachePolicy(64, 0.07, input, "Provider-managed", false), step: 64 } : null,
    note:
      "Shared context limit. Batch and cache stacking unverified." +
      (large ? "" : " No listed cache rate."),
    sources: [
      mistral + "models/" + id,
      mistral + "inference/pricing",
      mistral + "inference/batch-processing",
      mistral + "inference/conversations/advanced/prompt-caching",
      mistral + "api/endpoint/chat",
    ],
  };
}

// The second shared partial prefix creates a reusable unit for later requests.
function deepseek(
  id: string,
  name: string,
  input: number,
  output: number,
  read: number,
  small = false,
): Model {
  return {
    provider: "DeepSeek",
    id,
    name,
    family: id,
    small,
    context: 1000000,
    maxInput: 1000000,
    maxOutput: 384000,
    online: { input, output },
    offPeak: 0.5,
    batch: null,
    cache: { ...cachePolicy(1, read, input, "Best effort, hours to days", false), coldRequests: 2 },
    note: "Peak rates assumed unless adjusted. Cache requires an exact persisted prefix. No verified batch rate.",
    sources: [deep + "quick_start/pricing/", deep + "guides/kv_cache"],
  };
}

// Together lists context and no separate output cap. Stay within a conservative local output guard.
function hosted(
  id: string,
  name: string,
  context: number,
  input: number,
  output: number,
  read: number | null,
  small = false,
): Model {
  return {
    provider: "Together AI",
    id,
    name,
    family: id.startsWith("deepseek-ai/") ? "deepseek-flash" : id,
    small,
    context,
    maxInput: context,
    maxOutput: 8192,
    online: { input, output },
    batch: null,
    cache: null,
    unverifiedCache: read === null ? undefined : { read },
    note:
      "8,192 output guard (host cap unspecified). Batch runs at standard rates. " +
      (read === null
        ? "No cached rate listed."
        : "Cached read $" + read + "/M, eligibility unverified so excluded."),
    sources: [
      together + "serverless/models",
      together + "inference/batch/overview",
      "https://docs.together.ai/reference/chat-completions",
    ],
  };
}

// Keep exact billable versions, never turn a deprecated name or reasoning mode into a new model.
export const models: readonly Model[] = [
  gpt("gpt-6.3-astra", "GPT-6.3 Astra", 8, 0.4),
  gpt("gpt-6.2-sol", "GPT-6.2 Sol", 2, 0.1),
  gpt("gpt-6-luna", "GPT-6 Luna", 0.1, 0.01, true),
  {
    provider: price.provider,
    id: price.model,
    name: price.name,
    family: price.model,
    small: true,
    context: price.contextWindow,
    maxInput: price.contextWindow,
    maxOutput: price.maxOutputTokens,
    ...halfPriceBatch(price.inputMilliUsd / 1000, price.outputMilliUsd / 1000),
    cache: null,
    unverifiedCache: { read: 0.075 },
    note: "Cached reads $0.075/M. Minimum depends on settings, so cache savings are excluded.",
    sources: [price.source, open + "guides/batch", open + "guides/prompt-caching"],
  },
  anthropic("claude-fable-5-2", "Claude Fable 5.2", 8, 0.2),
  anthropic("claude-opus-5-5", "Claude Opus 5.5", 4, 0.2),
  anthropic("claude-sonnet-5-5", "Claude Sonnet 5.5", 2, 0.1),
  anthropic("claude-haiku-5-5", "Claude Haiku 5.5", 0.1, 0.01, true),
  gemini("Carbon", 4),
  gemini("Neon", 3),
  gemini("Hydrogen", 1.5, true),
  // Flash-Lite publishes separate input/output caps. Only use verified online and batch rates.
  {
    provider: "Google",
    id: "gemini-3.1-flash-lite",
    family: "gemini-3.1-flash-lite",
    name: "Gemini 3.1 Flash-Lite",
    small: true,
    context: 1048576 + 65536,
    maxInput: 1048576,
    maxOutput: 65536,
    ...halfPriceBatch(0.25, 1.5),
    cache: null,
    unverifiedCache: {
      read: 0.025,
      batchRead: 0.0125,
      storagePerMillionHour: 1,
      batchStoragePerMillionHour: 0.5,
    },
    note: "Explicit storage $1/M tokens per hour ($0.50 in batch). Cache eligibility unverified, so excluded.",
    sources: [google + "models/gemini-3.1-flash-lite", google + "caching?generate-content=true"],
  },
  mistralModel("mistral-large-4-0", "Mistral Large 4", 0.7, 2.1),
  mistralModel("mistral-small-4-0-26-03", "Mistral Small 4", 0.15, 0.6),
  mistralModel("ministral-3-3b-25-12", "Ministral 3 · 3B", 0.1, 0.1, true),
  deepseek("deepseek-v4-pro", "DeepSeek V4 Pro 0813", 1.32, 3.96, 0.044),
  deepseek("deepseek-flash", "DeepSeek V4.1 Flash 1214", 0.3, 1.2, 0.006, true),
  hosted("moonshotai/Kimi-K3.1-Pro", "Kimi K3.1 Pro", 1048576, 2, 10, 0.2),
  hosted(
    "deepseek-ai/DeepSeek-V4.1-Flash-1214",
    "DeepSeek V4.1 Flash 1214",
    1000000,
    0.24,
    0.96,
    0.0048,
  ),
  hosted("Qwen/Qwen3.5-9B", "Qwen3.5 9B", 262144, 0.17, 0.25, null, true),
];

// Only aliases explicitly accepted by the direct API are resolved.
export const flashAliases = ["deepseek-v4-flash", "deepseek-v4-flash-vision-exp"];

/** Resolve an exact hosted ID or a documented direct Flash alias. Names can span hosts. */
export function resolveModel(provider: string, id: string, catalog = models) {
  const canonicalId = provider === "DeepSeek" && flashAliases.includes(id) ? "deepseek-flash" : id;
  return catalog.find((item) => item.provider === provider && item.id === canonicalId);
}
