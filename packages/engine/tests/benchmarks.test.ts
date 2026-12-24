// Protect the link between a task, its public evaluation and the scores saved in reports.
import { expect, it } from "vitest";
import {
  capabilityCheck,
  defaults,
  models,
  optimize,
  serializeSnapshot,
  snapshot,
  snapshotSchema,
  strategies,
  tasks,
  type Task,
} from "../src/index.ts";

function model(id: string) {
  return models.find((entry) => entry.id === id)!;
}

const hydrogen = model("gemini-4-hydrogen");
const carbon = model("gemini-4-carbon");
const luna = model("gpt-6-luna");

it("covers every task and restricts scores to the verified catalog releases", () => {
  const counts = tasks.map(
    (task) =>
      models.filter((entry) => {
        const check = capabilityCheck(task, strategies[0], "Direct API", entry, entry);
        expect(check.reason).toBeNull();
        return check.assessment.benchmarkSource;
      }).length,
  );
  expect(counts).toEqual([6, 7, 8, 7, 5, 11]);

  // An unversioned Flash result cannot establish the score of the 1214 release; label Untested.
  for (const task of ["Chat", "Summarisation"] as const) {
    const check = capabilityCheck(
      task,
      strategies[1],
      "Direct API",
      hydrogen,
      model("deepseek-flash"),
    );
    expect(check.reason).toBeNull();
    expect(check.assessment.confidence).toBe("Untested");
    expect(check.assessment.comparison).toContain("→ unverified");
  }
});

it("uses the task's own score even when the same pair reverses order", () => {
  const chat = capabilityCheck("Chat", strategies[0], "Direct API", hydrogen, carbon);
  expect(chat.reason).toBeNull();
  expect(chat.assessment.comparison).toContain("80.60% → 85.90% (+5.30 pp)");
  expect(capabilityCheck("Chat", strategies[1], "Direct API", carbon, hydrogen).reason).toContain(
    "5 percentage points",
  );

  const qa = capabilityCheck("RAG / Q&A", strategies[0], "Direct API", hydrogen, carbon);
  expect(qa.reason).toBeTruthy();
  expect(qa.assessment.comparison).toContain("78.70% → 77.20% (-1.50 pp)");
  expect(
    capabilityCheck("RAG / Q&A", strategies[1], "Direct API", hydrogen, carbon).reason,
  ).toBeNull();
});

it("keeps judge ratings on a ten-point scale and caps balanced losses at half a point", () => {
  const task = "Summarisation";
  const small = capabilityCheck(task, strategies[1], "Direct API", hydrogen, carbon);
  expect(small.reason).toBeNull();
  expect(small.assessment.comparison).toContain("7.72/10 → 7.59/10 (-0.13 points)");
  expect(capabilityCheck(task, strategies[0], "Direct API", hydrogen, carbon).reason).toBeTruthy();
  expect(capabilityCheck(task, strategies[1], "Direct API", luna, hydrogen).reason).toContain(
    "0.5 points out of 10",
  );
});

it("never subtracts two ratings from different evaluations of the combined task", () => {
  const task = "Classification / extraction";
  const opus = model("claude-opus-5-5");
  const extraction = capabilityCheck(task, strategies[0], "Direct API", opus, luna);
  expect(extraction.assessment.comparison).toContain("6.61/10 → 7.68/10 (+1.07 points)");
  expect(extraction.reason).toBeNull();

  for (const strategy of strategies) {
    const check = capabilityCheck(task, strategy, "Direct API", opus, hydrogen);
    expect(check.assessment.comparison).toContain("6.61/10 → unverified");
    expect(check.assessment.comparison).not.toContain("8.42");
    expect(check.assessment.confidence).toBe("Untested");
    expect(check.reason).toBeNull();
  }
});

// Recalculate on the server path and round-trip the snapshot rather than relying
// on the live browser to reconstruct a historical comparison.
it.each([
  ["Chat", "80.60%", "labs.scale.com/leaderboard/multichallenge"],
  ["Classification / extraction", "8.42/10", "fronset.ai/benchmark/task/topic-section-assignment/"],
  ["Summarisation", "7.72/10", "fronset.ai/benchmark/task/structured-content-summarization/"],
  ["RAG / Q&A", "78.70%", "www.kaggle.com/facts-leaderboard"],
] as const)("preserves the %s score and source in a saved report", (task: Task, score, source) => {
  const rows = [{ ...defaults, provider: hydrogen.provider, model: hydrogen.id, task }];
  const live = optimize(rows).analyses[0]!.winner!.proof.assessment;
  const report = snapshotSchema.parse(JSON.parse(serializeSnapshot(snapshot(rows))));
  const saved = report.analyses[0]!.winner!.assessment!;
  expect(saved.comparison).toContain(score);
  expect(saved.benchmarkSource).toBe("https://" + source);
  expect(saved).toEqual(live);
});
