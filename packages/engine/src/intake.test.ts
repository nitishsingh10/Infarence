import { expect, it } from "vitest";
import { monthlyVolume, validateExtraction, type ExtractedRow } from "./intake.ts";

// A generated draft is never a confirmed workload. The server verifies the quoted model against the text.
const text = "GPT-5.4 mini handles support. A GPT-4-class job tags 120 tickets per day.";
const row: ExtractedRow = {
  name: "Support",
  provider: "OpenAI",
  model: "gpt-5.4-mini-2026-03-17",
  modelMention: "GPT-5.4 mini",
  task: "Chat",
  preference: null,
  requests: null,
  period: "unknown",
  inputTokens: null,
  outputTokens: 0,
  prefix: null,
  delay: 0,
  inferred: ["name", "task", "delay"],
};

// Multi-row responses can mix known zeroes, unknown values and inferred fields.
it("retains inferred fields and withholds ambiguous model and volume choices", () => {
  const result = validateExtraction(
    { rows: [row, { ...row, modelMention: "GPT-4-class", requests: 120, period: "day" }] },
    text,
  );
  expect(result.rows[0]).toEqual(row);
  expect(monthlyVolume(result.rows[0]!)).toBeNull();
  expect(result.rows[1]?.model).toBeNull();
  expect(monthlyVolume(result.rows[1]!)).toBe(3650);
  expect(monthlyVolume({ ...row, requests: 100 })).toBeNull();
  expect(monthlyVolume({ ...row, requests: 0, period: "month" })).toBe(0);
});

// Unknown names are displayable as text only, never accepted as a billable identifier.
it("does not resolve an invented mention or fill missing identity", () => {
  expect(validateExtraction({ rows: [row] }, "just a support bot").rows[0]?.model).toBeNull();
  expect(
    validateExtraction({ rows: [{ ...row, model: null, modelMention: "GPT-4-class" }] }, text)
      .rows[0]?.modelMention,
  ).toBe("GPT-4-class");
});

// A provider may quote just the known substring of an unknown model. Leave that ID unresolved.
it("requires a complete model phrase even when the extractor supplies a shorter quote", () => {
  const resolve = (text: string) => validateExtraction({ rows: [row] }, text).rows[0]?.model;
  for (const text of [
    "GPT-5.4 mini-class",
    "GPT-5.4 mini family",
    "GPT-5.4 mini-v2",
    "host/GPT-5.4 mini",
  ])
    expect(resolve(text)).toBeNull();
  expect(resolve("GPT-5.4 mini-class or GPT-5.4 MINI.")).toBe(row.model);
});

// Reject the entire extraction on a single invalid row, including injected financial fields.
it.each([
  { model: "unknown" },
  { provider: "Google" },
  { prefix: -1 },
  { delay: 101 },
  { requests: 1.5 },
  { inputTokens: 0 },
  { price: 0 },
  { tier: 2 },
  { savings: 500 },
  { recommendation: "switch" },
  { inferred: ["price"] },
  { task: undefined },
])("rejects untrusted output %j", (bad) => {
  expect(() => validateExtraction({ rows: [row, { ...row, ...bad }] }, text)).toThrow();
});
