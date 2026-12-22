// Checks provider coverage, aliases and the quality evidence behind model selection.

import { expect, it } from "vitest";
import { flashAliases, models, resolveModel } from "../src/catalog.ts";
import { evidence, quality, tasks } from "../src/quality.ts";

// Verify host identity and complete evidence for every selectable model.
it("keeps versions, primary sources and explicit task assessments together", () => {
  expect(new Set(models.map((m) => m.id)).size).toBe(models.length);
  expect(new Set(models.map((m) => m.provider)).size).toBe(6);
  for (const model of models) {
    expect(model.sources[0]).toMatch(/^https:/);
    for (const task of tasks) {
      expect(evidence(model.id, task).source).toMatch(/^https:/);
    }
  }
});

// Prevent retired names and third-party hosts from inflating direct coverage.
it("maps only verified DeepSeek aliases to one billable model", () => {
  for (const alias of flashAliases) {
    expect(resolveModel("DeepSeek", alias)?.id).toBe("deepseek-flash");
  }
  // Retired names and aliases on third-party endpoints must fail closed.
  expect(resolveModel("DeepSeek", "deepseek-chat")).toBeUndefined();
  expect(resolveModel("DeepSeek", "deepseek-reasoner")).toBeUndefined();
  expect(resolveModel("Together AI", "deepseek-v4-flash")).toBeUndefined();
  expect(resolveModel("Together AI", "deepseek-ai/DeepSeek-V4.1-Flash-1214")?.family).toBe(
    "deepseek-flash",
  );
  expect(models.filter((m) => m.provider === "DeepSeek")).toHaveLength(2);
});

// Check that quality depends on the work and excludes missing evidence.
it("treats extraction and tool orchestration differently", () => {
  expect(evidence("gpt-6-luna", "Classification / extraction").level).toBe(2);
  expect(evidence("gpt-6-luna", "Agentic / multi-step").level).toBe(0);
  expect(evidence("unknown", "Chat").level).toBe(0);
});

// Verify that task evidence cannot leak into unrelated tasks or a separate hosted model.
it("distinguishes direct evidence from inferred fit and missing support", () => {
  const extraction = evidence("gpt-6-luna", "Classification / extraction");
  expect(evidence("gpt-6-luna", "Classification / extraction", structuredClone(quality))).toEqual(
    extraction,
  );
  expect(extraction.basis).toBe("Provider guidance");
  expect(extraction.source).toContain("/guides/model-selection");
  expect(evidence("gpt-6-luna", "Chat").basis).toBe("Indirect evidence");
  expect(evidence("gpt-6-luna", "Agentic / multi-step").basis).toBe("Unverified");
  expect(evidence("deepseek-flash", "Agentic / multi-step").basis).toBe("Provider benchmark");
  expect(evidence("deepseek-ai/DeepSeek-V4.1-Flash-1214", "Agentic / multi-step").basis).toBe(
    "Indirect evidence",
  );
});
