// Guards exact money rounding and whole-number input parsing at the display boundary.

import { expect, it } from "vitest";
import { defaults, optimize, sample, USD } from "@infarence/engine";
import { convertCurrency, money, precision } from "../app/amounts";
import { readCount } from "../app/display";

// Two $0.006 rows each display as one cent in isolation, but together are worth $0.012.
it("finds a common precision for sub-cent workloads instead of adding rounded prices", () => {
  const row = {
    ...defaults,
    monthlyRequests: 1000,
    inputTokens: 8,
    outputTokens: 0,
    allowSwitch: false,
  };
  const report = optimize([row, row]);
  const digits = precision(report);
  expect(money(report.current, digits)).toBe("$0.012");
  expect(money(report.analyses[0]!.baseline.total, digits)).toBe("$0.006");
});

// Preserve sign, grouped dollars, zero and tiny charges in the new report currency scale.
it("formats small charges and negative changes without floating-point conversion", () => {
  expect(money(-1001n * USD)).toBe("−$1,001.00");
  expect(money(1n)).toBe("$0.00000000000000001");
  expect(money(0n)).toBe("$0.00");
});

// Check the exact annual amount and the visible reconciliation of the sample commitment.
it("reconciles visible technical and optional amounts separately", () => {
  const report = optimize(sample.map((row) => ({ ...row, strategy: "Maximum savings" })));
  const s = report.summary!;
  const cash = (v: bigint) => money(v, precision(report));
  expect([s.optimized, s.saving, s.annual, s.commitment, s.committed].map(cash)).toEqual([
    "$735.08",
    "$534.92",
    "$6,419.04",
    "$147.02",
    "$588.06",
  ]);
});

// Grouping is optional, but if used it must separate complete thousands.
it("distinguishes blank, invalid and grouped counts from zero", () => {
  expect(readCount(" ")).toBeUndefined();
  expect(readCount("0")).toBe(0);
  expect(readCount("1,000,000")).toBe(1_000_000);
  for (const text of ["1,2", "2.3", "-1", "1e3", "0x10"]) {
    expect(readCount(text)).toBeNaN();
  }
});

// FX conversion stays in exact integer units so totals and savings still reconcile cleanly.
it("converts USD amounts using forex rates without floating-point drift", () => {
  const inr = { code: "INR", symbol: "₹", rate: 92.85 };
  expect(convertCurrency(10n * USD, 92.85)).toBe(928_500_000_000_000_000_00n);
  expect(money(10n * USD, 2, inr)).toBe("₹928.50");
  expect(money(-5n * USD, 2, inr)).toBe("−₹464.25");
});
