/**
 * Exchange-rate maths.
 * `usdRates` maps currency → units per 1 USD (as returned by most free FX APIs).
 * `overrides` maps currency → units of the base currency per 1 unit (set manually by the owner).
 */
export interface RateTable {
  base: string;
  usdRates: Record<string, number>;
  overrides: Record<string, number>;
}

/** How many base-currency units one unit of `code` is worth, or null if unknown. */
export function valueInBase(code: string, table: RateTable): number | null {
  if (code === table.base) return 1;
  const manual = table.overrides[code];
  if (manual && manual > 0) return manual;
  const perUsdBase = table.usdRates[table.base];
  const perUsdCode = table.usdRates[code];
  if (!perUsdBase || !perUsdCode) return null;
  return perUsdBase / perUsdCode;
}

/** Rate such that 1 `from` = rate `to`. Null when either side is unknown. */
export function rateBetween(from: string, to: string, table: RateTable): number | null {
  if (from === to) return 1;
  const a = valueInBase(from, table);
  const b = valueInBase(to, table);
  if (a === null || b === null) return null;
  return a / b;
}
