// Checks public allowlists, private contact validation and historical snapshot compatibility.

import { expect, it } from "vitest";
import {
  sample,
  defaults,
  USD,
  snapshot,
  snapshotSchema,
  serializeSnapshot,
  contactSchema,
  saveSchema,
  publicRows,
} from "../src/index.ts";

// Neither an identifying name nor nested private columns should survive a public read.
it("returns only allowed inputs and exact frozen amounts", () => {
  const rows = sample.map((r) => ({
    ...r,
    strategy: "Maximum savings" as const,
    name: "private@example.org",
  }));
  expect(JSON.stringify(publicRows(rows))).not.toContain("private");
  const original = snapshot(rows);
  const stored = JSON.parse(serializeSnapshot(original));
  stored.email = "private";
  stored.analyses[0].inputs.name = "private";
  stored.analyses[0].baseline.model.role = "private";
  stored.analyses[0].winner.parts[0].band = "private";
  const restored = snapshotSchema.parse(stored);
  expect(restored).toEqual(original);
  expect(serializeSnapshot(restored)).not.toContain("private");
  expect(restored.summary?.saving).toBe((53492n * USD) / 100n);
});

// Historical reports are readable independently of live model eligibility.
it("reads retired IDs without repricing and retains missing plans", () => {
  const stored = JSON.parse(serializeSnapshot(snapshot(sample)));
  stored.analyses[0].inputs.model = "retired-id";
  stored.pricingVersion = "previous";
  const report = snapshotSchema.parse(stored);
  expect(report.pricingVersion).toBe("previous");
  expect(report.analyses[0]?.inputs.model).toBe("retired-id");
  expect(
    snapshot([{ ...defaults, allowSwitch: false, preference: "Must stay frontier" }]).summary,
  ).toBeNull();
});

// Reject forged totals and lead records without a requested purpose.
it("separates report inputs from consent and private fields", () => {
  const input = { requestId: crypto.randomUUID(), rows: sample };
  expect(saveSchema.safeParse({ ...input, total: 1 }).success).toBe(false);
  expect(saveSchema.safeParse({ ...input, email: "private@example.org" }).success).toBe(false);
  const contact = { email: "  USER@EXAMPLE.ORG ", followUp: false, alerts: false, delivery: true };
  expect(contactSchema.parse(contact).email).toBe("user@example.org");
  expect(contactSchema.safeParse({ ...contact, delivery: false }).success).toBe(false);
  expect(contactSchema.safeParse({ ...contact, email: "no" }).success).toBe(false);
});
