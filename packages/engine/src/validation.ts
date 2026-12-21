// Shared whole-number constraints for both generations of the estimator.

import { z } from "zod";

// Even a month at the largest supported context fits in a JS safe integer.
export const maximumMonthlyRequests = 1_000_000_000;

/** Require inclusive bounds without coercing an empty field into zero. */
export function integerInRange(
  minimum: number,
  maximum: number,
  wording: "legacy" | "editor" = "editor",
) {
  const lower = wording === "legacy" ? "Enter at least " : "Minimum ";
  const upper = wording === "legacy" ? "Enter at most " : "Maximum ";

  return z
    .int("Enter a whole number.")
    .min(minimum, lower + minimum + ".")
    .max(maximum, upper + maximum.toLocaleString("en-US") + ".");
}
