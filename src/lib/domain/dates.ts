/** Calendar-date helpers working on "YYYY-MM-DD" strings (no time zones involved). */

export function todayIn(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(
      new Date(),
    );
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function makeDate(year: number, month: number, day: number): string {
  // Normalise month overflow (month may be 0 or 13).
  const d = new Date(Date.UTC(year, month - 1, 1));
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const clamped = Math.min(day, daysInMonth(y, m));
  return `${y}-${pad(m)}-${pad(clamped)}`;
}

export function parts(date: string): { y: number; m: number; d: number } {
  const [y, m, d] = date.split("-").map(Number);
  return { y, m, d };
}

export function addDays(date: string, days: number): string {
  const { y, m, d } = parts(date);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  const a = parts(from);
  const b = parts(to);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000);
}

export function monthStart(date: string): string {
  const { y, m } = parts(date);
  return makeDate(y, m, 1);
}

export function monthEnd(date: string): string {
  const { y, m } = parts(date);
  return makeDate(y, m, daysInMonth(y, m));
}

export function addMonths(date: string, months: number): string {
  const { y, m, d } = parts(date);
  return makeDate(y, m + months, d);
}

/** "2026-12" style key. */
export function monthKey(date: string): string {
  return date.slice(0, 7);
}

/**
 * Next occurrence (today or later) of a given day of month.
 * Short months clamp, e.g. day 31 in February → Feb 28/29.
 */
export function nextDayOfMonth(day: number, today: string): string {
  const { y, m } = parts(today);
  const thisMonth = makeDate(y, m, day);
  return thisMonth >= today ? thisMonth : makeDate(y, m + 1, day);
}

export function formatDate(date: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  const { y, m, d } = parts(date);
  return new Intl.DateTimeFormat("en", { ...opts, timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** "Today", "Yesterday", "Mon 3 Dec" … */
export function friendlyDate(date: string, today: string): string {
  const diff = daysBetween(date, today);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff === -1) return "Tomorrow";
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return formatDate(date, sameYear ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
}

/** "in 12 days", "tomorrow", "today", "3 days ago". */
export function relativeDays(date: string, today: string): string {
  const diff = daysBetween(today, date);
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff === -1) return "yesterday";
  return diff > 0 ? `in ${diff} days` : `${-diff} days ago`;
}
