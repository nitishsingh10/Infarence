// Loads the public snapshot for server rendering, metadata and the social preview.

import { cache } from "react";
import { reportId, snapshotSchema, type Snapshot } from "@infarence/engine";
import { money, precision } from "../../amounts";

// Read the same stored snapshot for the document and its head. Never recalculate with new rates.
export const readReport = cache(async (id: string) => {
  if (!reportId.safeParse(id).success) {
    return null;
  }
  const api =
    process.env.REPORT_API_ORIGIN || process.env.NEXT_PUBLIC_API_ORIGIN || "http://localhost:4000";
  try {
    const response = await fetch(new URL("/reports/" + id, api), {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      return undefined;
    }
    return snapshotSchema.parse(await response.json());
  } catch {
    // A temporary outage is different from a missing report.
    return undefined;
  }
});

// Use the same signs and precision in the metadata, image and headline.
export function headline(data: Snapshot) {
  const summary = data.summary;
  const amount = summary?.saving ?? data.current;
  let label = "Current monthly bill";
  if (summary) {
    label = amount < 0n ? "Monthly increase" : "Monthly savings";
  }

  const value = money(amount < 0n ? -amount : amount, precision(data));
  return { label, value, title: label + " of " + value + " · Infarence" };
}
