// Pins the intake provider limits and derives the conservative cost of one extraction.

// Standard on-demand text prices, checked 2026-12-20. No tools, images, premium tiers or retries.
// https://console.groq.com/docs/model/openai/gpt-oss-20b
// https://console.groq.com/docs/api-reference#chat-create
export const intakeRate = {
  model: "openai/gpt-oss-20b",
  inputNanoUsd: 170,
  outputNanoUsd: 360,
  contextTokens: 131072,
  maxCompletionTokens: 4096,
  checkedOn: "2026-12-20",
  recheckBy: "2027-01-19",
} as const;

// Over-reserve the full input context (including schema, messages and hidden overhead)
// PLUS the entire completion cap including reasoning. Ignore even verified cache discounts.
export const reservationNanoUsd =
  intakeRate.contextTokens * intakeRate.inputNanoUsd +
  intakeRate.maxCompletionTokens * intakeRate.outputNanoUsd;

// The ledger counts nanodollars, unlike the finer scale used by the workload optimizer.
export const dailyLimitNanoUsd = 5_000_000_000;
