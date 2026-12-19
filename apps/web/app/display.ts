import type { estimateMonthlyCost } from "@infarence/engine";

export const formatCount = (count: number) => count.toLocaleString("en-US");

export function readCount(raw: string) {
  const value = raw.trim();
  if (!value) return undefined;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)) return NaN;
  return Number(value.replaceAll(",", ""));
}

function round(nanoUsd: bigint, digits: number) {
  const unit = 10n ** BigInt(9 - digits);
  return (nanoUsd + unit / 2n) / unit;
}

function money(nanoUsd: bigint, digits: number) {
  const amount = round(nanoUsd, digits);
  const scale = 10n ** BigInt(digits);
  return "$" + (amount / scale).toLocaleString("en-US") +
    "." + (amount % scale).toString().padStart(digits, "0");
}

export function displayBill(bill: ReturnType<typeof estimateMonthlyCost>) {
  const { input, output, totalNanoUsd } = bill;
  // Show extra precision only when cents hide a charge or fail to reconcile.
  let digits = 2;
  while (digits < 9 && (
    [input, output].some(line => line.nanoUsd > 0n && round(line.nanoUsd, digits) === 0n) ||
    round(input.nanoUsd, digits) + round(output.nanoUsd, digits) !== round(totalNanoUsd, digits)
  )) digits++;
  return {
    input: money(input.nanoUsd, digits),
    output: money(output.nanoUsd, digits),
    monthly: money(totalNanoUsd, digits),
    annual: money(totalNanoUsd * 12n, digits),
  };
}
