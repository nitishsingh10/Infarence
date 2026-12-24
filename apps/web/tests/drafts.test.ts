// Checks local draft restoration, sample provenance and incomplete user inputs.

import { expect, it } from "vitest";
import { defaults, sample } from "@infarence/engine";
import { draft, restore, validate } from "../app/drafts";

// Preserve exact strings and booleans through a browser storage round trip.
it("round trips multiple rows and their assumptions", () => {
  const saved = restore(JSON.stringify(sample.map(draft)));
  expect(validate(saved).valid).toEqual(sample);
});

// Unfinished input must survive reload without becoming a free workload.
it("preserves blanks and identifies the affected row", () => {
  const edited = { ...draft(defaults), monthlyRequests: "" };
  const result = validate(restore(JSON.stringify([draft(defaults), edited])));
  expect(result.valid).toBeUndefined();
  expect(result.errors[1]?.monthlyRequests).toBeTruthy();
});

// Discard unexpected structures and never trust saved results.
it("rejects corrupt or enriched storage", () => {
  expect(() => restore("invalid")).toThrow();
  expect(() => restore(JSON.stringify([{ ...draft(defaults), total: 0 }]))).toThrow();
});

// An explicitly personal row remains personal even if its values match the original example.
it("restores sample provenance without sending it to the engine", () => {
  const personal = draft(sample[0]!);
  const stored = [
    personal,
    { ...personal, example: true },
    { ...personal, example: true, name: "Changed" },
  ];
  const rows = restore(JSON.stringify(stored));
  expect(rows.map((row) => row.example)).toEqual([false, true, false]);
  expect(validate(rows).valid?.[0]).toEqual(sample[0]);
});

// Upgrade previously persisted examples without marking partial or edited rows disposable.
it("recognizes original samples in older local drafts", () => {
  const legacy = JSON.stringify(sample.map(draft), (key, value) =>
    key === "example" ? undefined : value,
  );
  expect(restore(legacy).map((row) => row.example)).toEqual([true, true]);
  expect(
    restore(legacy.replace("Live support assistant", "My support")).map((row) => row.example),
  ).toEqual([false, true]);
});

// Existing visitors should not lose drafts or inherit an unrequested downgrade.
it("upgrades stored rows without quality settings and retains a later explicit choice", () => {
  const raw = JSON.stringify([draft(defaults)], (key, value) =>
    ["strategy", "application"].includes(key) ? undefined : value,
  );
  const restored = restore(raw);
  expect(restored[0]?.strategy).toBe("Preserve current capability");
  expect(validate(restored).valid).toEqual([defaults]);
  const editor = { ...defaults, strategy: "Balanced savings", application: "Antigravity" } as const;
  expect(validate(restore(JSON.stringify([draft(editor)]))).valid).toEqual([editor]);
});
