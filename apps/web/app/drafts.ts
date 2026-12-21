import { defaults, reportSchema, sample, type Row } from "@infarence/engine";
import { formatCount, readCount } from "./display";

// Keep incomplete strings in storage. An empty numeric input is different from a confirmed zero.
export type Draft = { -readonly [K in keyof Row]: Row[K] extends boolean ? boolean : string } & {
  // Editor-only provenance. Validation below projects just the billable row fields.
  example: boolean;
};
export const storageKey = "infarence.manual.v2";
const keys = Object.keys(defaults) as (keyof Row)[];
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

// Check the shape before restoring any fields from this browser. Never restore computed prices.
export function restore(raw: string): Draft[] {
  const rows: unknown = JSON.parse(raw);
  const template = draft(defaults);
  if (
    !Array.isArray(rows) ||
    rows.length > 30 ||
    !rows.every(
      (item) =>
        item &&
        typeof item === "object" &&
        Object.keys(item).length === keys.length + Number(typeof item.example === "boolean") &&
        keys.every((key) => typeof item[key] === typeof template[key]),
    )
  ) {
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

// Normalize only numeric fields. Let the shared strict schema check all ranges and model identities.
export function validate(rows: Draft[]) {
  const parsed = reportSchema.safeParse(
    rows.map((row) =>
      Object.fromEntries(
        keys.map((key) => [
          key,
          typeof defaults[key] === "number" ? readCount(String(row[key])) : row[key],
        ]),
      ),
    ),
  );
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
