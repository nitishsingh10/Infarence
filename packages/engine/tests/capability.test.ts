// Check pinned scores and version/host boundaries independently of the cost ranking.
import {
  defaults,
  optimize,
  rowSchema,
  snapshot,
  serializeSnapshot,
  snapshotSchema,
  USD,
  type Row,
} from "../src/index.ts";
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

// Reproduce the 360-call workload from the deployed app, including the original
// routing scenario, before checking which proposed changes remain possible.
const session: Row = {
  ...defaults,
  provider: "Google",
  model: hydrogen.id,
  task: "Agentic / multi-step",
  monthlyRequests: 360,
  inputTokens: 19200,
  outputTokens: 4800,
};

function analyze(changes: Partial<Row> = {}) {
  return optimize([{ ...session, ...changes }]).analyses[0]!;
}

it("keeps Hydrogen by default and never borrows another endpoint's score", () => {
  const original = analyze();
  expect(original.baseline.total).toBe((23328n * USD) / 1000n);
  expect(original.winner?.kind).toBe("keep");
  expect(original.pilot).toBeNull();
  expect(analyze({ confirmed: true, allowSwitch: false }).winner?.saving).toBe(0n);
  const maximum = analyze({ strategy: "Maximum savings" });
  expect(maximum.winner?.saving).toBe((2001024n * USD) / 100000n);
  expect(maximum.winner?.proof.assessment.comparison).toContain("Capability difference unknown");
  for (const application of ["Antigravity", "Cursor", "Other app"] as const) {
    const constrained = analyze({ strategy: "Maximum savings", application, confirmed: true });
    expect(constrained.plans.some((plan) => plan.target.model.family === "deepseek-flash")).toBe(
      false,
    );
  }
});

it("keeps same-model savings and counts only real confirmed partial routes when switching is off", () => {
  const locked = { allowSwitch: false, strategy: "Maximum savings" } as const;
  const pilot = analyze(locked);
  expect(pilot.winner?.saving).toBe(0n);
  expect(pilot.reason).toContain("confirm the easy share");
  expect(pilot.pilot?.saving).toBe((575424n * USD) / 100000n);
  const confirmed = analyze({ ...locked, confirmed: true }).winner!;
  expect(confirmed.kind).toBe("route");
  expect(confirmed.saving).toBe(pilot.pilot?.saving);
  expect(confirmed.parts.map((part) => part.best.requests)).toEqual([252, 108]);
  expect(analyze({ allowSwitch: false, delay: 100 }).winner?.saving).toBe(
    pilot.baseline.total / 2n,
  );
  expect(
    analyze({ allowSwitch: false, prefix: 100, onlineHit: 90 }).winner?.saving,
  ).toBeGreaterThan(0n);
  expect(analyze({ ...locked, easy: 100, confirmed: true }).winner?.kind).toBe("keep");
});

it("allows a verified gain and permits a 0.50 point drop only in balanced or maximum mode", () => {
  const carbon = { application: "Antigravity", model: "gemini-4-carbon" } as const;
  expect(analyze(carbon).winner?.kind).toBe("keep");
  expect(analyze({ ...carbon, strategy: "Balanced savings" }).winner?.target.model.id).toBe(
    "gemini-4-neon",
  );
  const coding = analyze({
    task: "Code generation",
    provider: "Anthropic",
    model: "claude-fable-5-2",
    preference: "Good enough is fine",
    strategy: "Balanced savings",
  });
  expect(coding.winner?.target.model.id).toBe("claude-sonnet-5-5");
  const opus = analyze({ provider: "Anthropic", model: "claude-opus-5-5" });
  expect(opus.plans.every((p) => p.proof.level >= opus.original.proof.level)).toBe(true);
  expect(
    analyze({ model: "gemini-4-neon" }).alternatives.some(
      (p) => p.target.model.id === "claude-sonnet-5-5",
    ),
  ).toBe(true);
});

it("defaults legacy inputs safely and freezes the report's original basis", () => {
  const legacy: Record<string, unknown> = { ...session };
  delete legacy.strategy;
  delete legacy.application;
  const parsed = rowSchema.parse(legacy);
  expect(parsed.strategy).toBe("Preserve current capability");
  expect(rowSchema.safeParse({ ...legacy, strategy: "unlimited" }).success).toBe(false);
  expect(rowSchema.safeParse({ ...legacy, application: "forged" }).success).toBe(false);
  const report = snapshot([{ ...session, application: "Antigravity" }]);
  const frozen = JSON.parse(serializeSnapshot(report));
  const saved = frozen.analyses[0];
  expect(saved.inputs.application).toBe("Antigravity");
  expect(saved.winner.assessment.comparison).toContain("53.53%");
  expect(saved.winner.assessment.applicationSource).toContain("antigravity.google");
  delete saved.winner.assessment;
  delete saved.inputs.application;
  delete saved.inputs.strategy;
  const historical = snapshotSchema.parse(frozen).analyses[0]!;
  expect(historical.winner!.assessment).toBeUndefined();
  expect(historical.inputs.strategy).toBeUndefined();
  expect(historical.inputs.application).toBeUndefined();
});
