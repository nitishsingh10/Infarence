// Exercises untrusted draft validation without a provider call.

import { expect, it } from "vitest";
import { monthlyVolume, validateExtraction, type ExtractedRow } from "../src/intake.ts";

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
    {
      rows: [
        row,
        { ...row, name: "Tags", modelMention: "GPT-4-class", requests: 120, period: "day" },
      ],
    },
    text,
  );
  expect(result.rows[0]).toEqual(row);
  expect(monthlyVolume(result.rows[0]!)).toBeNull();
  expect(result.rows[1]?.model).toBeNull();
  expect(monthlyVolume(result.rows[1]!)).toBe(3650);
  expect(monthlyVolume({ ...row, requests: 100 })).toBeNull();
  expect(monthlyVolume({ ...row, requests: 0, period: "month" })).toBe(0);
});

// A real response missed "every day" when the model and traffic were in different sentences.
it("keeps a single workload's model and recovers an explicit daily period", () => {
  const description =
    "Customer support runs on GPT-6.3 astra. The team handles 240 chats every day. Replies require 800 input and 60 output tokens.";
  for (const name of ["Customer support", "Customer support chatbot"]) {
    const source = {
      ...row,
      name,
      model: "gpt-6.3-astra",
      modelMention: "GPT-6.3 astra",
      requests: 240,
      inputTokens: 800,
      outputTokens: 60,
    };
    const draft = validateExtraction({ rows: [source] }, description);
    expect(draft.rows[0]).toMatchObject({ ...source, period: "day" });
    expect(monthlyVolume(draft.rows[0]!)).toBe(7300);
    expect(validateExtraction(draft, description)).toEqual(draft);
  }
});

// The same literal workload must yield the same volume for every possible provider period.
it.each(["unknown", "day", "week", "month", "year"])(
  "prefers every day over provider period %s",
  (period) => {
    const description = "Support uses GPT-6.3 Astra. We process 120 chats every day.";
    const source = {
      ...row,
      model: "gpt-6.3-astra",
      modelMention: "GPT-6.3 Astra",
      requests: 120,
      period,
    };
    const result = validateExtraction({ rows: [source] }, description);
    expect(result.rows[0]?.period).toBe("day");
    expect(monthlyVolume(result.rows[0]!)).toBe(3650);
    expect(validateExtraction(result, description)).toEqual(result);
  },
);

// Explicit units only apply to their own count, even when two rows have the same volume.
it("resolves periods per workload and withholds conflicting units", () => {
  const support = { ...row, requests: 120, period: "year" };
  const rows = [support, { ...support, name: "Tagging" }];
  const result = validateExtraction(
    { rows },
    "Support handles 120 chats each week. Tagging handles 120 monthly requests.",
  );
  expect(result.rows.map(monthlyVolume)).toEqual([520, 120]);
  for (const text of [
    "120 chats per day or week",
    "120 daily chats per month",
    "120 chats daily and 120 chats weekly",
  ]) {
    expect(validateExtraction({ rows: [support] }, text).rows[0]?.period).toBe("unknown");
  }
});

// Never borrow a period from a different count or resolve an ambiguous time basis.
it("leaves unclear volume descriptions for manual review", () => {
  for (const description of [
    "120 chats per day or week",
    "120 chats. 200 chats every day.",
    "200 chats every day.",
  ]) {
    const draft = validateExtraction({ rows: [{ ...row, requests: 120 }] }, description);
    expect(draft.rows[0]?.period).toBe("unknown");
  }
});

// Decimal averages cannot be represented by the estimator's whole monthly request count.
it("never rounds away annual requests or silently creates extra ones", () => {
  for (const requests of [1, 4, 5, 6, 7, 11, 13, 1000]) {
    expect(monthlyVolume({ ...row, requests, period: "year" })).toBeNull();
  }
  for (const requests of [0, 12, 24, 120000]) {
    expect(monthlyVolume({ ...row, requests, period: "year" })).toBe(requests / 12);
  }
  expect(monthlyVolume({ ...row, requests: 1, period: "week" })).toBeNull();
  expect(monthlyVolume({ ...row, requests: 1, period: "day" })).toBeNull();
  expect(monthlyVolume({ ...row, requests: 3, period: "week" })).toBe(13);
});

// Copying the first model into a second row must fail even if the extractor changes row order.
it("grounds the model and inferred host in the same passage as each workload", () => {
  const description =
    "Support uses GPT-5.4 mini for 1,000 monthly requests. Tagging uses a GPT-4-class model for 20,000 monthly requests.";
  const support: ExtractedRow = { ...row, requests: 1000, period: "month", inferred: ["provider"] };
  const tagging = { ...support, name: "Tagging", requests: 20000 };
  for (const rows of [
    [support, tagging],
    [tagging, support],
  ]) {
    const draft = validateExtraction({ rows }, description);
    expect(draft.rows.find((r) => r.name === "Support")).toEqual(support);
    expect(draft.rows.find((r) => r.name === "Tagging")).toMatchObject({
      provider: null,
      model: null,
      modelMention: null,
      inferred: [],
    });
    expect(validateExtraction(draft, description)).toEqual(draft);
  }
});

// Repeated model use is valid only when the description provides separate supporting passages.
it("accepts repeated literals in distinct workloads but refuses to share one passage", () => {
  const rows = [row, { ...row, name: "Tagging" }];
  for (const separator of ["; ", "\n", ". "]) {
    const text = "Support uses GPT-5.4 mini" + separator + "Tagging uses GPT-5.4 mini.";
    expect(validateExtraction({ rows }, text).rows.map((r) => r.model)).toEqual([
      row.model,
      row.model,
    ]);
  }
  const draft = validateExtraction(
    { rows },
    "Support uses GPT-5.4 mini and tagging uses a GPT-4-class bot.",
  );
  expect(draft.rows.map((r) => r.model)).toEqual([null, null]);
});

// Unknown names are displayable as text only, never accepted as a billable identifier.
it("does not resolve an invented mention or fill missing identity", () => {
  expect(validateExtraction({ rows: [row] }, "just a support bot").rows[0]?.model).toBeNull();
  const unknown = { rows: [{ ...row, model: null, modelMention: "GPT-4-class" }] };
  expect(validateExtraction(unknown, text).rows[0]?.modelMention).toBeNull();
  expect(validateExtraction(unknown, "Support uses GPT-4-class").rows[0]?.modelMention).toBe(
    "GPT-4-class",
  );
});

// An excluded model is neither a billable identity nor a suggestion for the review form.
it.each([
  "Support uses GPT-6 Luna, not GPT-5.4 mini.",
  "Support does not use GPT-5.4 mini but uses GPT-6 Luna.",
  "Support doesn’t use GPT-5.4 mini, it uses GPT-6 Luna.",
  "Support uses GPT-6 Luna instead of GPT-5.4 mini.",
  "Support uses GPT-6 Luna rather than GPT-5.4 mini.",
  "GPT-5.4 mini is not used for support, GPT-6 Luna is.",
])("accepts only the affirmed model in %s", (description) => {
  const source = { ...row, inferred: ["name", "provider"] };
  const rejected = validateExtraction({ rows: [source] }, description);
  expect(rejected.rows[0]).toMatchObject({
    provider: null,
    model: null,
    modelMention: null,
    inferred: ["name"],
  });
  expect(validateExtraction(rejected, description)).toEqual(rejected);
  const luna = { ...source, model: "gpt-6-luna", modelMention: "GPT-6 Luna" };
  expect(validateExtraction({ rows: [luna] }, description).rows[0]).toEqual(luna);
});

// Keep the decision local to the workload, including when one row excludes another's model.
it("handles negation separately in each workload", () => {
  const description = "Support no longer uses GPT-5.4 mini. Tagging uses GPT-5.4 mini.";
  const result = validateExtraction({ rows: [row, { ...row, name: "Tagging" }] }, description);
  expect(result.rows.map((r) => r.model)).toEqual([null, row.model]);
});

// A shared display name alone cannot establish which host billed the workload.
const flash = "DeepSeek V4.1 Flash 1214";
const hosts = [
  ["DeepSeek", "deepseek-flash"],
  ["Together AI", "deepseek-ai/DeepSeek-V4.1-Flash-1214"],
] as const;
it.each(hosts)("requires independent host evidence for a %s suggestion", (provider, model) => {
  const candidate: ExtractedRow = {
    ...row,
    provider,
    model,
    modelMention: flash,
    inferred: ["provider"],
  };
  const resolve = (text: string) => validateExtraction({ rows: [candidate] }, text).rows[0];
  const ambiguous = { provider: null, model: null, modelMention: flash, inferred: [] };
  expect(
    resolve(
      "We use " + flash + " for 100,000 monthly requests with 1,000 input and 200 output tokens.",
    ),
  ).toMatchObject(ambiguous);
  expect(resolve(flash + " via DeepSeek or Together AI")).toMatchObject(ambiguous);
  expect(resolve(flash + " is not hosted by " + provider)).toMatchObject(ambiguous);
  expect(resolve(flash + " via " + provider)).toMatchObject({ provider, model });
  expect(
    resolve(flash + " on " + (provider === "DeepSeek" ? "Together AI" : "DeepSeek")),
  ).toMatchObject(ambiguous);
  expect(
    validateExtraction({ rows: [{ ...candidate, model: null, inferred: [] }] }, flash).rows[0],
  ).toMatchObject(ambiguous);
  expect(
    validateExtraction({ rows: [{ ...candidate, modelMention: model }] }, model).rows[0],
  ).toMatchObject({ provider, model });
});

// Multiple hosts can appear in one description. A cue must belong to the matching workload.
it("keeps hosting evidence local and preserves direct Flash aliases", () => {
  const hosted = { ...row, provider: "Together AI", model: hosts[1][1], modelMention: flash };
  const result = validateExtraction(
    { rows: [hosted, { ...hosted, name: "Tagging" }] },
    "Support uses " + flash + " on Together AI. Tagging uses " + flash + ".",
  );
  expect(result.rows[0]).toMatchObject(hosted);
  expect(result.rows[1]).toMatchObject({ provider: null, model: null });
  for (const model of ["deepseek-v4-flash", "deepseek-v4-flash-vision-exp"]) {
    const alias = { ...row, provider: "DeepSeek", model, modelMention: model };
    expect(validateExtraction({ rows: [alias] }, model).rows[0]).toEqual(alias);
  }
});

// A provider may quote just the known substring of an unknown model. Leave that ID unresolved.
it("requires a complete model phrase even when the extractor supplies a shorter quote", () => {
  const resolve = (text: string) => validateExtraction({ rows: [row] }, text).rows[0]?.model;
  for (const text of [
    "GPT-5.4 mini-class",
    "GPT-5.4 mini family",
    "GPT-5.4 mini-v2",
    "host/GPT-5.4 mini",
  ]) {
    expect(resolve(text)).toBeNull();
  }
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
