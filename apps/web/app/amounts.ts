// Formats exact engine amounts with optional live FX conversion without floating-point drift.

import { USD, type Report, type Snapshot } from "@infarence/engine";

export type CurrencyFormat = {
  code: string;
  symbol: string;
  rate: number;
};

export const usdFormat: CurrencyFormat = { code: "USD", symbol: "$", rate: 1 };

// Round signed changes symmetrically. All inputs remain exact until this display boundary.
const absolute = (value: bigint) => (value < 0n ? -value : value);

export function convertCurrency(value: bigint, rate: number) {
  if (rate === 1) {
    return value;
  }
  const scaledRate = BigInt(Math.round(rate * 1_000_000));
  return (value * scaledRate) / 1_000_000n;
}

function rounded(value: bigint, digits: number) {
  const unit = USD / 10n ** BigInt(digits);
  return ((absolute(value) + unit / 2n) / unit) * (value < 0n ? -1n : 1n);
}

// Add precision if independently rounded line items would contradict the visible bill.
export function precision(report: Report | Snapshot, rate = 1) {
  const summary = report.summary;
  if (!summary) {
    return 2;
  }

  const convert = (amount: bigint) => convertCurrency(amount, rate);

  // Compare the headline with row totals, the four contributions and the separate offer.
  const rows = report.analyses;
  const reconciliations: [bigint, bigint[]][] = [
    [convert(report.current), rows.map((analysis) => convert(analysis.baseline.total))],
    [convert(summary.optimized), rows.map((analysis) => convert(analysis.winner!.total))],
    [convert(report.current), [convert(summary.optimized), convert(summary.saving)]],
    [
      convert(summary.saving),
      summary.contributions.map((contribution) => convert(contribution.value)),
    ],
    [convert(summary.saving), rows.map((analysis) => convert(analysis.winner!.saving))],
    [convert(summary.optimized), [convert(summary.committed), convert(summary.commitment)]],
    ...rows.map((analysis): [bigint, bigint[]] => [
      convert(analysis.baseline.total),
      [convert(analysis.winner!.total), convert(analysis.winner!.saving)],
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
export function money(value: bigint, digits = 2, currency: CurrencyFormat = usdFormat) {
  const converted = convertCurrency(value, currency.rate);
  while (converted && digits < 17 && !rounded(converted, digits)) {
    digits++;
  }
  const scaled = rounded(converted, digits);
  const scale = 10n ** BigInt(digits);
  const fraction = (absolute(scaled) % scale)
    .toString()
    .padStart(digits, "0")
    .replace(/0+$/, "")
    .padEnd(2, "0");
  return (
    (scaled < 0n ? "−" : "") +
    currency.symbol +
    (absolute(scaled) / scale).toLocaleString("en-US") +
    "." +
    fraction
  );
}
