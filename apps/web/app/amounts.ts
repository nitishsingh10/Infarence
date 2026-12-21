// Formats exact engine amounts without introducing inconsistent totals in the visible bill.

import { USD, type Report, type Snapshot } from "@infarence/engine";

// Round signed changes symmetrically. All inputs remain exact until this display boundary.
const absolute = (value: bigint) => (value < 0n ? -value : value);

function rounded(value: bigint, digits: number) {
  const unit = USD / 10n ** BigInt(digits);
  return ((absolute(value) + unit / 2n) / unit) * (value < 0n ? -1n : 1n);
}

// Add precision if independently rounded line items would contradict the visible bill.
export function precision(report: Report | Snapshot) {
  const summary = report.summary;
  if (!summary) {
    return 2;
  }

  // Compare the headline with row totals, the four contributions and the separate offer.
  const rows = report.analyses;
  const reconciliations: [bigint, bigint[]][] = [
    [report.current, rows.map((analysis) => analysis.baseline.total)],
    [summary.optimized, rows.map((analysis) => analysis.winner!.total)],
    [report.current, [summary.optimized, summary.saving]],
    [summary.saving, summary.contributions.map((contribution) => contribution.value)],
    [summary.saving, rows.map((analysis) => analysis.winner!.saving)],
    [summary.optimized, [summary.committed, summary.commitment]],
    ...rows.map((analysis): [bigint, bigint[]] => [
      analysis.baseline.total,
      [analysis.winner!.total, analysis.winner!.saving],
    ]),
  ];

  // Start at cents. Additional digits are needed when an item would disappear or
  // when rounding the parts separately gives a different answer from rounding the sum.
  for (let digits = 2; digits < 17; digits++) {
    const round = (amount: bigint) => rounded(amount, digits);
    const consistent = reconciliations.every(([total, items]) => {
      const allVisible = items.every((item) => item === 0n || round(item) !== 0n);
      const displayedSum = items.reduce((sum, item) => sum + round(item), 0n);
      return allVisible && round(total) === displayedSum;
    });

    if (consistent) {
      return digits;
    }
  }

  return 17;
}

// Preserve at least cents for every amount and show a real minus sign on negative savings.
export function money(value: bigint, digits = 2) {
  while (value && digits < 17 && !rounded(value, digits)) {
    digits++;
  }
  const scaled = rounded(value, digits);
  const scale = 10n ** BigInt(digits);
  const fraction = (absolute(scaled) % scale)
    .toString()
    .padStart(digits, "0")
    .replace(/0+$/, "")
    .padEnd(2, "0");
  return (
    (scaled < 0n ? "−" : "") +
    "$" +
    (absolute(scaled) / scale).toLocaleString("en-US") +
    "." +
    fraction
  );
}
