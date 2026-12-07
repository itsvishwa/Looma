import { addDays, formatDate, makeDate, parts } from "./dates";
import type { Schedule } from "./types";

/**
 * The date of the n-th occurrence (0-based). Always computed from the start date,
 * so "every month on the 31st" is the 31st again in March after a 28-day February.
 */
export function occurrenceDate(s: Schedule, n: number): string {
  const { y, m, d } = parts(s.startDate);
  switch (s.freq) {
    case "monthly":
      return makeDate(y, m + n * s.interval, d);
    case "yearly":
      return makeDate(y, m + 12 * n * s.interval, d);
    case "weekly":
      return addDays(s.startDate, 7 * s.interval * n);
    case "days":
      return addDays(s.startDate, s.interval * n);
  }
}

/** The date of occurrence number `count`, or null if the schedule has ended by then. */
export function nextAfterCount(s: Schedule, count: number): string | null {
  if (s.endAfter !== undefined && count >= s.endAfter) return null;
  const date = occurrenceDate(s, count);
  if (s.endDate && date > s.endDate) return null;
  return date;
}

/** Upcoming dates from occurrence `count` onwards, up to and including `until`. */
export function datesUntil(s: Schedule, count: number, until: string, max = 60): string[] {
  const out: string[] = [];
  for (let n = count; out.length < max; n++) {
    const date = nextAfterCount(s, n);
    if (!date || date > until) break;
    out.push(date);
  }
  return out;
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Plain-English summary, e.g. "Every month on the 25th". */
export function describeSchedule(s: Schedule): string {
  const { y, m, d } = parts(s.startDate);
  const every = (unit: string) => (s.interval === 1 ? `Every ${unit}` : `Every ${s.interval} ${unit}s`);
  let text: string;
  switch (s.freq) {
    case "monthly":
      text = `${every("month")} on the ${ordinal(d)}`;
      break;
    case "yearly":
      text = `${every("year")} on ${formatDate(s.startDate, { day: "numeric", month: "long" })}`;
      break;
    case "weekly":
      text = `${every("week")} on ${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}`;
      break;
    case "days":
      text = s.interval === 1 ? "Every day" : `Every ${s.interval} days`;
      break;
  }
  if (s.endAfter !== undefined) text += `, ${s.endAfter} times`;
  else if (s.endDate) text += `, until ${formatDate(s.endDate, { day: "numeric", month: "short", year: "numeric" })}`;
  return text;
}
