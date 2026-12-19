import { expect, it } from "vitest";
import { defaults, sample } from "@infarence/engine";
import { draft, restore, validate } from "./drafts";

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
