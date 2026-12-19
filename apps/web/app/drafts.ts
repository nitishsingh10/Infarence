import { defaults, reportSchema, type Row } from "@infarence/engine";
import { formatCount, readCount } from "./display";

// Keep incomplete strings in storage. An empty numeric input is different from a confirmed zero.
export type Draft = { -readonly [K in keyof Row]: Row[K] extends boolean ? boolean : string };
export const storageKey = "infarence.manual.v2";
const keys = Object.keys(defaults) as (keyof Row)[];
export function draft(row: Row): Draft {
  return Object.fromEntries(
    keys.map((key) => {
      const value = row[key];
      return [key, typeof value === "number" ? formatCount(value) : value];
    }),
  ) as Draft;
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
        Object.keys(item).length === keys.length &&
        keys.every((key) => typeof item[key] === typeof template[key]),
    )
  )
    throw new Error("Unreadable saved workload");
  return rows;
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
