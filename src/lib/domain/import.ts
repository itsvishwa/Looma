import { isIsoDate, makeDate } from "./dates";
import { normalizeText } from "./rules";
import { parseAmount } from "@/lib/money";
import type { DateFormat, ImportMapping } from "./types";

export type Cell = string;
export type Grid = Cell[][];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function year(y: string): number {
  const n = Number(y);
  return y.length <= 2 ? 2000 + n : n;
}

function valid(y: number, m: number, d: number): string | null {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1970 && y <= 2100)) return null;
  const iso = makeDate(y, m, d);
  // makeDate clamps (e.g. 31 Feb → 28 Feb); a clamped date means the input was invalid.
  return isIsoDate(iso) && Number(iso.slice(8)) === d ? iso : null;
}

/** Parse a statement date cell into "YYYY-MM-DD". `format` decides ambiguous numeric dates like 03/04/2026. */
export function parseDateCell(raw: Cell, format: DateFormat): string | null {
  const s = String(raw ?? "").trim().replace(/[T ]\d{1,2}:\d{2}.*$/, "");
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return valid(Number(m[1]), Number(m[2]), Number(m[3]));
  // 03 Dec 2026, 03-Dec-26, 3 December 2026
  m = s.match(/^(\d{1,2})[\s\-/.]+([A-Za-z]{3,9})[\s\-/.,]+(\d{2,4})$/);
  if (m) {
    const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    return mi < 0 ? null : valid(year(m[3]), mi + 1, Number(m[1]));
  }
  // Dec 3, 2026
  m = s.match(/^([A-Za-z]{3,9})[\s.]+(\d{1,2}),?\s+(\d{2,4})$/);
  if (m) {
    const mi = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    return mi < 0 ? null : valid(year(m[3]), mi + 1, Number(m[2]));
  }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    const [a, b, y] = [Number(m[1]), Number(m[2]), year(m[3])];
    if (format === "MDY") return valid(y, a, b);
    if (format === "DMY") return valid(y, b, a);
    return null;
  }
  // 20261203
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return valid(Number(m[1]), Number(m[2]), Number(m[3]));
  return null;
}

/** Pick the date format that reads the most cells (day-first wins ties, as most banks outside the US use it). */
export function guessDateFormat(values: Cell[]): DateFormat {
  const score = (f: DateFormat) => values.filter((v) => parseDateCell(v, f) !== null).length;
  const formats: DateFormat[] = ["DMY", "MDY", "YMD"];
  return formats.reduce((best, f) => (score(f) > score(best) ? f : best), "DMY");
}

/**
 * Parse a statement amount cell into signed minor units.
 * Handles "1,234.50", "(1,234.50)", "1,234.50-", "1.234,50", "Rs. 1,234", "1,234.50 DR" / "CR".
 */
export function parseAmountCell(raw: Cell, currency: string): number | null {
  let s = String(raw ?? "").trim();
  if (!s) return null;
  let negative = false;
  if (/\bDR\.?$/i.test(s)) {
    negative = true;
    s = s.replace(/\bDR\.?$/i, "");
  } else s = s.replace(/\bCR\.?$/i, "");
  // Drop currency words and symbols ("Rs.", "LKR", "$") before reading the number.
  s = s.replace(/[A-Za-z]+\.?/g, "").replace(/[^\d.,()\-+]/g, "");
  if (/^\(.*\)$/.test(s)) {
    negative = !negative;
    s = s.slice(1, -1);
  }
  if (s.endsWith("-")) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  }
  s = s.replace(/^\+/, "");
  if (!s || /[^\d.,]/.test(s)) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    // Whichever comes last is the decimal separator.
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    // "12,50" is a decimal comma; "1,234" and "1,234,567" are thousands.
    s = /^\d+,\d{1,2}$/.test(s) ? s.replace(",", ".") : s.replace(/,/g, "");
  }
  if ((s.match(/\./g) ?? []).length > 1) return null;
  const minor = parseAmount(s, currency);
  if (minor === null) return null;
  return negative ? -minor : minor;
}

const DATE_HDR = /(^|\b)(txn |transaction |trans |posting |post(ed)? |booking )?date\b/i;
const DESC_HDR = /desc|narration|detail|particular|merchant|payee|memo|remark|reference|transaction$/i;
const DEBIT_HDR = /debit|withdraw|money out|paid out|outflow|\bdr\b/i;
const CREDIT_HDR = /credit|deposit|money in|paid in|inflow|\bcr\b/i;
const AMOUNT_HDR = /amount|value|sum/i;
const BALANCE_HDR = /balance/i;

/** Find the header row: the first row (in the top 25) with a "date"-like cell and at least two other cells. */
export function findHeaderRow(grid: Grid): number {
  for (let i = 0; i < Math.min(grid.length, 25); i++) {
    const cells = grid[i].map((c) => String(c ?? "").trim());
    if (cells.filter(Boolean).length >= 3 && cells.some((c) => DATE_HDR.test(c) && c.length < 30)) return i;
  }
  return 0;
}

export function headerSignature(header: Cell[]): string {
  return header.map((c) => normalizeText(String(c ?? ""))).join("|");
}

/** A best guess at the column mapping, which the user then confirms. */
export function guessMapping(grid: Grid): ImportMapping {
  const headerRow = findHeaderRow(grid);
  const header = (grid[headerRow] ?? []).map((c) => String(c ?? "").trim());
  const find = (rx: RegExp, exclude: number[] = []) =>
    header.findIndex((h, i) => h && rx.test(h) && !exclude.includes(i) && !BALANCE_HDR.test(h));

  // Prefer "Transaction date" / "Date" over "Value date".
  let dateCol = header.findIndex((h) => DATE_HDR.test(h) && !/value/i.test(h));
  if (dateCol < 0) dateCol = find(DATE_HDR);
  const debitCol = find(DEBIT_HDR, [dateCol]);
  const creditCol = find(CREDIT_HDR, [dateCol, debitCol]);
  const amountCol = find(AMOUNT_HDR, [dateCol, debitCol, creditCol]);
  let descCol = find(DESC_HDR, [dateCol, debitCol, creditCol, amountCol]);
  if (descCol < 0) {
    // Fall back to the column with the longest text.
    const body = grid.slice(headerRow + 1, headerRow + 30);
    let best = -1;
    let bestLen = 0;
    header.forEach((_, i) => {
      if ([dateCol, debitCol, creditCol, amountCol].includes(i)) return;
      const len = body.reduce((s, r) => s + String(r[i] ?? "").replace(/[\d.,\s-]/g, "").length, 0);
      if (len > bestLen) [best, bestLen] = [i, len];
    });
    descCol = best;
  }
  const split = debitCol >= 0 && creditCol >= 0;
  const dates = grid.slice(headerRow + 1, headerRow + 60).map((r) => r[dateCol] ?? "");
  return {
    headerRow,
    dateCol: Math.max(0, dateCol),
    dateFormat: guessDateFormat(dates),
    descCol: Math.max(0, descCol),
    amountMode: split ? "split" : "single",
    ...(split ? { debitCol, creditCol } : { amountCol: Math.max(0, amountCol >= 0 ? amountCol : debitCol >= 0 ? debitCol : creditCol) }),
    invert: false,
  };
}

export interface ParsedRow {
  /** Row index in the original sheet (for messages). */
  line: number;
  date: string | null;
  description: string;
  /** Signed minor units: negative = money out of the account. */
  amount: number | null;
  error?: string;
}

/** Turn the sheet into transactions-to-be using the mapping. Blank and summary rows are skipped. */
export function mapRows(grid: Grid, mapping: ImportMapping, currency: string): ParsedRow[] {
  const out: ParsedRow[] = [];
  for (let i = mapping.headerRow + 1; i < grid.length; i++) {
    const row = grid[i] ?? [];
    if (row.every((c) => !String(c ?? "").trim())) continue;
    const rawDate = String(row[mapping.dateCol] ?? "").trim();
    const description = String(row[mapping.descCol] ?? "").replace(/\s+/g, " ").trim();
    let amount: number | null = null;
    if (mapping.amountMode === "single") {
      amount = parseAmountCell(row[mapping.amountCol ?? -1] ?? "", currency);
    } else {
      const debit = parseAmountCell(row[mapping.debitCol ?? -1] ?? "", currency);
      const credit = parseAmountCell(row[mapping.creditCol ?? -1] ?? "", currency);
      if (debit !== null || credit !== null) amount = (credit ? Math.abs(credit) : 0) - (debit ? Math.abs(debit) : 0);
    }
    if (amount !== null && mapping.invert) amount = -amount;
    const date = parseDateCell(rawDate, mapping.dateFormat);
    // Rows without a date are usually totals or footers: skip them quietly.
    if (!date && !rawDate) continue;
    const error = !date ? `Couldn't read the date "${rawDate}".` : amount === null || amount === 0 ? "No amount." : undefined;
    if (!date && /total|balance|opening|closing/i.test(rawDate + description)) continue;
    out.push({ line: i + 1, date, description, amount, error });
  }
  return out;
}

/**
 * A stable id for an imported row, so importing the same statement twice doesn't double up.
 * Identical rows in one file (two coffees on the same day) get #2, #3… so both are kept.
 */
export function fingerprints(accountId: string, rows: Array<{ date: string; amount: number; description: string }>): string[] {
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const key = `${accountId}|${r.date}|${r.amount}|${normalizeText(r.description)}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return n === 1 ? key : `${key}#${n}`;
  });
}

/**
 * Parse CSV text into a grid of strings. Handles quoted fields, escaped quotes, CRLF,
 * and guesses the delimiter (comma, semicolon or tab) from the first lines.
 */
export function parseCsv(text: string): Grid {
  const src = text.replace(/^﻿/, "");
  const sample = src.split(/\r?\n/).slice(0, 10).join("\n");
  const delim = [",", ";", "\t"].reduce((best, d) => (sample.split(d).length > sample.split(best).length ? d : best), ",");
  const rows: Grid = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") {
      quoted = true;
    } else if (ch === delim) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim()));
}
