// Parses user-typed numbers that may use a decimal comma ("72,5") — the
// Finnish iOS keyboard types one, and Number() alone returns NaN for it.
export function parseDecimal(text: string): number {
  return Number(text.trim().replace(',', '.'));
}
