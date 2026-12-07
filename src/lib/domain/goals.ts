import { daysBetween, parts } from "./dates";
import type { Goal } from "./types";

export function goalProgress(goal: Pick<Goal, "target" | "targetDate">, saved: number, today: string) {
  const remaining = Math.max(0, goal.target - saved);
  const percent = goal.target > 0 ? Math.min(100, (saved / goal.target) * 100) : 0;
  let monthsLeft: number | undefined;
  let perMonth: number | undefined;
  if (goal.targetDate) {
    const a = parts(today);
    const b = parts(goal.targetDate);
    // Count this month if there are days left in it before the target date.
    monthsLeft = Math.max(0, (b.y - a.y) * 12 + (b.m - a.m) + (b.d >= a.d ? 1 : 0));
    perMonth = remaining > 0 ? (monthsLeft > 0 ? Math.ceil(remaining / monthsLeft) : remaining) : 0;
  }
  const status: "done" | "late" | "going" =
    remaining === 0 ? "done" : goal.targetDate && daysBetween(today, goal.targetDate) < 0 ? "late" : "going";
  return { saved, remaining, percent, monthsLeft, perMonth, status };
}
