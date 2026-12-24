// Check pinned scores and version/host boundaries independently of the cost ranking.
import { expect, it } from "vitest";
import {
  applicationSupport,
  capabilityCheck,
  strategies,
  type Strategy,
} from "../src/capability.ts";
import { models } from "../src/catalog.ts";

const find = (id: string) => models.find((model) => model.id === id)!;
const hydrogen = find("gemini-4-hydrogen");

function compare(model: string, strategy: Strategy = strategies[0]) {
  return capabilityCheck("Agentic / multi-step", strategy, "Direct API", hydrogen, find(model));
}

it("distinguishes a score decrease from missing host evidence", () => {
  const flash = compare("deepseek-flash");
  expect(flash.assessment.comparison).toContain("53.53% → 44.95% (-8.58 pp)");
  expect(flash.reason).toBeTruthy();
  expect(compare("mistral-large-4-0").assessment.comparison).toContain("-27.27 pp");
  expect(compare("deepseek-ai/DeepSeek-V4.1-Flash-1214").assessment.comparison).toContain(
    "→ unverified",
  );
  expect(compare("gpt-5.4-mini-2026-03-17", "Balanced savings").reason).toBeTruthy();
  expect(compare("deepseek-flash", "Maximum savings").reason).toBeNull();
});

it("compares only like tasks and permits bounded losses only by explicit choice", () => {
  const neon = find("gemini-4-neon");
  const carbon = find("gemini-4-carbon");
  expect(compare(neon.id).reason).toBeNull();
  expect(
    capabilityCheck("Code generation", strategies[0], "Direct API", hydrogen, neon).reason,
  ).toBeTruthy();
  expect(
    capabilityCheck("Agentic / multi-step", strategies[0], "Antigravity", carbon, neon).reason,
  ).toBeTruthy();
  expect(
    capabilityCheck("Agentic / multi-step", strategies[1], "Antigravity", carbon, neon).reason,
  ).toBeNull();
  expect(compare("deepseek-flash", strategies[1]).reason).toBeTruthy();
});

it("keeps app constraints independent of savings and treats unknowns conservatively", () => {
  expect(applicationSupport("Cursor", "gpt-6.2-sol").listed).toBe(true);
  expect(applicationSupport("Antigravity", "gpt-6.2-sol").listed).toBe(false);
  expect(applicationSupport("Other app", hydrogen.id).listed).toBe(false);
  expect(
    capabilityCheck("Chat", "Maximum savings", "Antigravity", hydrogen, find("deepseek-flash"))
      .reason,
  ).toContain("Antigravity");
});
