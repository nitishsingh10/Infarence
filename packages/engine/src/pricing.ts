// Pins the original single-model rate and source for the backwards-compatible /estimate route.

// Standard global text processing, without caching, batching or tool calls.
// A thousandth of a dollar per million tokens equals one nanodollar per token.
export const price = {
  version: "2026-12-19.1",
  checkedOn: "2026-12-19",
  source: "https://developers.openai.com/api/docs/models/gpt-5.4-mini",
  provider: "OpenAI",
  model: "gpt-5.4-mini-2026-03-17",
  name: "GPT-5.4 mini",
  currency: "USD",
  tokensPerUnit: 1_000_000,
  inputMilliUsd: 750,
  outputMilliUsd: 4_500,
  contextWindow: 400_000,
  maxOutputTokens: 128_000,
} as const;
