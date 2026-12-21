// Parses and formats whole request and token counts for the editor and results.

// Show monthly volumes with stable group separators regardless of browser locale.
export const formatCount = (count: number) => count.toLocaleString("en-US");

// Preserve missing values and reject fractions, malformed grouping and scientific notation.
export function readCount(raw: string) {
  const value = raw.trim();
  if (!value) {
    return undefined;
  }
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value)) {
    return NaN;
  }
  return Number(value.replaceAll(",", ""));
}
