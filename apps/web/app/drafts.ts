// Converts between editor strings and validated engine rows, including older local drafts.

import {
  applications,
  strategies,
  trafficPatterns,
  defaults,
  reportSchema,
  sample,
  type Row,
} from "@infarence/engine";
import { formatCount, readCount } from "./display";

// Keep incomplete strings in storage. An empty numeric input is different from a confirmed zero.
export type Draft = { -readonly [K in keyof Row]: Row[K] extends boolean ? boolean : string } & {
  // Editor-only provenance. Validation below projects just the billable row fields.
  example: boolean;
};

export const storageKey = "infarence.manual.v2";
const keys = Object.keys(defaults) as (keyof Row)[];

// Never format a draft again during restore. It may contain deliberately empty fields.
export function draft(row: Row): Draft {
  const fields = Object.fromEntries(
    keys.map((key) => {
      const value = row[key];
      return [key, typeof value === "number" ? formatCount(value) : value];
    }),
  );
  return { ...fields, example: false } as Draft;
}

// Only the initial and explicitly loaded examples are disposable on AI confirmation.
export function examples(): Draft[] {
  return sample.map((row) => ({ ...draft(row), example: true }));
}

// Check the shape once against the editor field types, including optional legacy provenance.
const draftTemplate = draft(defaults);

function hasDraftFields(item: unknown): item is Omit<Draft, "example"> & { example?: boolean } {
  if (!item || typeof item !== "object") {
    return false;
  }

  const fields = item as Record<string, unknown>;
  const expectedCount = keys.length + Number(typeof fields.example === "boolean");
  return (
    Object.keys(fields).length === expectedCount &&
    applications.includes(fields.application as Row["application"]) &&
    strategies.includes(fields.strategy as Row["strategy"]) &&
    trafficPatterns.includes(fields.trafficPattern as Row["trafficPattern"]) &&
    keys.every((key) => typeof fields[key] === typeof draftTemplate[key])
  );
}

// Check the shape before restoring any fields from this browser. Never restore computed prices.
export function restore(raw: string): Draft[] {
  const parsed: unknown = JSON.parse(raw);
  // Only fill newly introduced settings. Preserve all older incomplete fields
  // and continue rejecting unexpected keys and corrupt values.
  const rows = Array.isArray(parsed)
    ? parsed.map((item: unknown) =>
        item && typeof item === "object" && !Array.isArray(item)
          ? {
              strategy: defaults.strategy,
              application: defaults.application,
              trafficPattern: defaults.trafficPattern,
              ...item,
            }
          : item,
      )
    : parsed;
  if (!Array.isArray(rows) || rows.length > 30 || !rows.every(hasDraftFields)) {
    throw new Error("Unreadable saved workload");
  }

  // Older arrays have no flag. Recognize their exact original sample rows only in place.
  // A stale flag alone can never discard an edited or partially filled workload.
  const originals = examples();
  return rows.map((item, index) => {
    const matches = (original: Draft) => keys.every((key) => original[key] === item[key]);
    const example =
      item.example === undefined
        ? !!originals[index] && matches(originals[index])
        : item.example && originals.some(matches);
    return { ...item, example };
  });
}

// Project only engine fields. This keeps the sample marker and any browser metadata local.
function engineInputs(row: Draft) {
  return Object.fromEntries(
    keys.map((key) => {
      const numeric = typeof defaults[key] === "number";
      const value = numeric ? readCount(String(row[key])) : row[key];
      return [key, value];
    }),
  );
}

// Only the shared engine decides whether every row is ready to price.
export function validate(rows: Draft[]) {
  const parsed = reportSchema.safeParse(rows.map(engineInputs));

  // Index messages by row and field so collapsed editors can still signal issues.
  const errors = rows.map(() => ({}) as Partial<Record<keyof Row, string>>);
  for (const issue of parsed.error?.issues ?? []) {
    const [index, field] = issue.path;
    if (typeof index === "number" && typeof field === "string") {
      errors[index]![field as keyof Row] ??= issue.message;
    }
  }
  return { valid: parsed.data, errors };
}

// Keep a backup of the active browser session in JS memory so navigating between
// `/` and `/breakdown` still preserves edits when localStorage is unavailable.
let memoryDrafts: Draft[] | null = null;

export function readMemoryDrafts(): Draft[] | null {
  return memoryDrafts ? memoryDrafts.map((row) => ({ ...row })) : null;
}

export function writeMemoryDrafts(next: Draft[] | null) {
  memoryDrafts = next ? next.map((row) => ({ ...row })) : null;
}
