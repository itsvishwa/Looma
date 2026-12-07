/**
 * Money helpers. Amounts are always stored as integer *minor units* (e.g. cents)
 * together with an ISO 4217 currency code — never as floating point numbers.
 */

const decimalsCache = new Map<string, number>();

/** Number of decimal places a currency uses (USD → 2, JPY → 0, KWD → 3). */
export function currencyDecimals(currency: string): number {
  const code = currency.toUpperCase();
  const cached = decimalsCache.get(code);
  if (cached !== undefined) return cached;
  let d = 2;
  try {
    d = new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions()
      .maximumFractionDigits ?? 2;
  } catch {
    d = 2;
  }
  decimalsCache.set(code, d);
  return d;
}

export function isValidCurrency(code: string): boolean {
  if (!/^[A-Z]{3}$/.test(code)) return false;
  try {
    new Intl.NumberFormat("en", { style: "currency", currency: code });
    return true;
  } catch {
    return false;
  }
}

/**
 * Parse user input like "1,250.5" into minor units. Returns null when invalid.
 * Rounds half away from zero to the currency's precision.
 */
export function parseAmount(input: string, currency: string): number | null {
  const cleaned = input.replace(/[,\s]/g, "").trim();
  if (!/^-?\d*(\.\d*)?$/.test(cleaned) || cleaned === "" || cleaned === "-" || cleaned === ".") {
    return null;
  }
  const decimals = currencyDecimals(currency);
  const negative = cleaned.startsWith("-");
  const [intPart = "0", fracPart = ""] = cleaned.replace("-", "").split(".");
  const padded = (fracPart + "0".repeat(decimals + 1)).slice(0, decimals + 1);
  const keep = padded.slice(0, decimals);
  const roundDigit = Number(padded[decimals] ?? "0");
  let minor = Number(intPart || "0") * 10 ** decimals + Number(keep || "0");
  if (roundDigit >= 5) minor += 1;
  if (!Number.isSafeInteger(minor)) return null;
  return negative ? -minor : minor;
}

/** Minor units → plain decimal string for inputs, e.g. 125050 USD → "1250.50". */
export function toDecimalString(minor: number, currency: string): string {
  const decimals = currencyDecimals(currency);
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const intPart = Math.floor(abs / 10 ** decimals);
  const frac = decimals > 0 ? "." + String(abs % 10 ** decimals).padStart(decimals, "0") : "";
  return `${negative ? "-" : ""}${intPart}${frac}`;
}

/** Minor units → major units as a number (for charts/maths only, never storage). */
export function toMajor(minor: number, currency: string): number {
  return minor / 10 ** currencyDecimals(currency);
}

export function fromMajor(major: number, currency: string): number {
  return Math.round(major * 10 ** currencyDecimals(currency));
}

export interface FormatOptions {
  /** Show "+" for positive amounts. */
  signed?: boolean;
  /** Compact notation, e.g. 1.2M. */
  compact?: boolean;
  /** Most decimals shown in compact notation (default 1). */
  compactDigits?: number;
  /** Hide the currency code/symbol. */
  plain?: boolean;
}

/** Human formatting, e.g. formatMoney(125050, "LKR") → "LKR 1,250.50". */
export function formatMoney(minor: number, currency: string, opts: FormatOptions = {}): string {
  const decimals = currencyDecimals(currency);
  const major = minor / 10 ** decimals;
  const fmt = new Intl.NumberFormat("en", {
    style: opts.plain ? "decimal" : "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: opts.compact ? 0 : decimals,
    maximumFractionDigits: opts.compact ? (opts.compactDigits ?? 1) : decimals,
    notation: opts.compact ? "compact" : "standard",
    signDisplay: opts.signed ? "exceptZero" : "auto",
  });
  return fmt.format(major);
}

/** Convert an amount between currencies using a rate (1 `from` = rate `to`). */
export function convertMinor(minor: number, from: string, to: string, rate: number): number {
  if (from === to) return minor;
  const major = toMajor(minor, from) * rate;
  return fromMajor(major, to);
}

/** All ISO currency codes the runtime knows about. */
export function allCurrencies(): string[] {
  try {
    return Intl.supportedValuesOf("currency");
  } catch {
    return ["USD", "EUR", "GBP", "LKR", "INR", "AUD", "CAD", "SGD", "JPY", "AED"];
  }
}

export function currencyName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Base minor units per minor unit of `from` (handles currencies with different decimal places). */
export function minorRatio(from: string, to: string, rate: number): number {
  if (from === to) return 1;
  return (rate * 10 ** currencyDecimals(to)) / 10 ** currencyDecimals(from);
}
