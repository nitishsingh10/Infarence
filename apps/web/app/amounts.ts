import { USD, type Report, type Snapshot } from "@infarence/engine";

// Round signed changes symmetrically. All inputs remain exact until this display boundary.
const abs = (value: bigint) => (value < 0n ? -value : value);

function rounded(value: bigint, digits: number) {
  const unit = USD / 10n ** BigInt(digits);
  return ((abs(value) + unit / 2n) / unit) * (value < 0n ? -1n : 1n);
}

// Add precision if independently rounded line items would contradict the visible bill.
export function precision(report: Report | Snapshot) {
  const s = report.summary;
  if (!s) {
    return 2;
  }
  const rows = report.analyses;
  const sums: [bigint, bigint[]][] = [
    [report.current, rows.map((a) => a.baseline.total)],
    [s.optimized, rows.map((a) => a.winner!.total)],
    [report.current, [s.optimized, s.saving]],
    [s.saving, s.contributions.map((c) => c.value)],
    [s.saving, rows.map((a) => a.winner!.saving)],
    [s.optimized, [s.committed, s.commitment]],
    ...rows.map((a): [bigint, bigint[]] => [a.baseline.total, [a.winner!.total, a.winner!.saving]]),
  ];
  // Stop at the first precision where both line items and the total agree.
  for (let digits = 2; digits < 17; digits++) {
    const r = (v: bigint) => rounded(v, digits);
    if (
      sums.every(
        ([total, items]) =>
          items.every((v) => !v || r(v) !== 0n) &&
          r(total) === items.reduce((sum, v) => sum + r(v), 0n),
      )
    ) {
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
  const fraction = (abs(scaled) % scale)
    .toString()
    .padStart(digits, "0")
    .replace(/0+$/, "")
    .padEnd(2, "0");
  return (
    (scaled < 0n ? "−" : "") + "$" + (abs(scaled) / scale).toLocaleString("en-US") + "." + fraction
  );
}
