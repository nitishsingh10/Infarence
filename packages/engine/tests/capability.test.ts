// Check pinned scores and version/host boundaries independently of the cost ranking.
import {
  defaults,
  optimize,
  rowSchema,
  sample,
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

it("distinguishes tested score drops from untested switches without blocking missing scores", () => {
  const flash = compare("deepseek-flash");
  expect(flash.assessment.confidence).toBe("Tested");
  expect(flash.assessment.comparison).toContain("53.53% → 44.95% (-8.58 pp)");
  expect(flash.reason).toBeTruthy();
  expect(compare("mistral-large-4-0").assessment.comparison).toContain("-27.27 pp");
  const hostedFlash = compare("deepseek-ai/DeepSeek-V4.1-Flash-1214");
  expect(hostedFlash.assessment.confidence).toBe("Untested");
  expect(hostedFlash.assessment.comparison).toContain("→ unverified");
  expect(hostedFlash.reason).toBeNull();
  const mini = compare("gpt-5.4-mini-2026-03-17", "Balanced savings");
  expect(mini.assessment.confidence).toBe("Untested");
  expect(mini.reason).toBeNull();
  expect(compare("deepseek-flash", "Maximum savings").reason).toBeNull();
});

it("compares like tasks when tested, permits untested tier matches and enforces app restrictions", () => {
  const neon = find("gemini-4-neon");
  const carbon = find("gemini-4-carbon");
  expect(compare(neon.id).reason).toBeNull();
  expect(compare(neon.id).assessment.confidence).toBe("Tested");
  // Missing benchmark on Code generation does not block; it is labeled Untested.
  const code = capabilityCheck("Code generation", strategies[0], "Direct API", hydrogen, neon);
  expect(code.reason).toBeNull();
  expect(code.assessment.confidence).toBe("Untested");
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

it("allows untested tier-matched switches by default while enforcing tested drops and app lists", () => {
  const original = analyze();
  expect(original.baseline.total).toBe((23328n * USD) / 1000n);
  // Under Direct API + Preserve, Untested tier-2 switches (e.g. Together AI) are allowed,
  // while tested direct DeepSeek Flash (-8.58 pp) remains blocked.
  expect(original.checks.find((c) => c.model.id === "deepseek-flash")?.reason).toBeTruthy();
  expect(original.winner?.proof.assessment.confidence).toBe("Untested");
  // Antigravity restricts destinations to Gemini models, keeping Hydrogen on Preserve.
  const antigravity = analyze({ application: "Antigravity" });
  expect(antigravity.winner?.kind).toBe("keep");
  expect(antigravity.pilot).toBeNull();
  expect(
    analyze({ confirmed: true, allowSwitch: false, application: "Antigravity" }).winner?.saving,
  ).toBe(0n);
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
    application: "Cursor",
    preference: "Good enough is fine",
    strategy: "Balanced savings",
  });
  expect(coding.winner?.target.model.id).toBe("gemini-4-hydrogen");
  expect(coding.winner?.proof.assessment.confidence).toBe("Untested");
  expect(
    coding.alternatives.some(
      (a) =>
        a.target.model.id === "claude-sonnet-5-6" && a.proof.assessment.confidence === "Untested",
    ),
  ).toBe(true);
  expect(
    coding.alternatives.some(
      (a) =>
        a.target.model.id === "claude-sonnet-5-5" && a.proof.assessment.confidence === "Tested",
    ),
  ).toBe(true);
  const opus = analyze({ provider: "Anthropic", model: "claude-opus-5-5" });
  expect(opus.plans.every((p) => p.proof.level >= opus.original.proof.level)).toBe(true);
  expect(
    analyze({ model: "gemini-4-neon" }).alternatives.some(
      (p) => p.target.model.id === "claude-sonnet-5-5",
    ),
  ).toBe(true);
});

it("always returns three options including rejected models and computes savings ranges", () => {
  // Antigravity + Must stay frontier only has Gemini Carbon eligible -> fills 2 rejected options.
  const narrow = analyze({
    application: "Antigravity",
    preference: "Must stay frontier",
    model: "gemini-4-carbon",
  });
  expect(narrow.options).toHaveLength(3);
  expect(narrow.allOptions.length).toBeGreaterThan(3);
  expect(narrow.options.some((opt) => !opt.eligible && opt.reason)).toBe(true);
  // Switching produces a ±15% savings range while keeping produces an exact point estimate.
  const switched = optimize(sample);
  expect(switched.summary?.savingRange.low).toBeLessThan(switched.summary!.saving);
  expect(switched.summary?.savingRange.high).toBeGreaterThan(switched.summary!.saving);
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
  expect(report.analyses[0]?.baseline.tier).toBe("General");
  expect(report.analyses[0]?.winner?.tier).toBe("General");
  expect(report.analyses[0]?.allOptions?.length).toBeGreaterThan(3);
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
