import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import { createTransaction } from "./transactions";
import { getAccount } from "./accounts";
import { createLoanPayment } from "./loans";
import { UserError } from "./errors";
import { nextAfterCount } from "@/lib/domain/recurring";
import type { RecurringItem, Schedule } from "@/lib/domain/types";

interface RecurringDoc {
  _id: ObjectId;
  kind: RecurringItem["kind"];
  accountId: string;
  toAccountId?: string;
  amount: number;
  toAmount?: number;
  categoryId?: string;
  payee?: string;
  note?: string;
  schedule: Schedule;
  mode: RecurringItem["mode"];
  nextDate: string | null;
  count: number;
  paused: boolean;
  /** Why it was paused automatically (e.g. its account was deleted). */
  problem?: string;
  createdAt: Date;
}

export type RecurringInput = Omit<RecurringItem, "id" | "nextDate" | "count" | "paused" | "createdAt">;

interface Settings {
  baseCurrency: string;
  fxOverrides: Record<string, number>;
}

async function col() {
  return (await getDb()).collection<RecurringDoc>("recurring");
}

function toItem(d: RecurringDoc): RecurringItem & { problem?: string } {
  return {
    id: d._id.toHexString(),
    kind: d.kind,
    accountId: d.accountId,
    toAccountId: d.toAccountId,
    amount: d.amount,
    toAmount: d.toAmount,
    categoryId: d.categoryId,
    payee: d.payee,
    note: d.note,
    schedule: d.schedule,
    mode: d.mode,
    nextDate: d.nextDate,
    count: d.count,
    paused: d.paused,
    problem: d.problem,
    createdAt: d.createdAt.toISOString(),
  };
}

function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "")) as T;
}

/** How many occurrences fall before `today` (they're skipped unless you ask to back-fill). */
function countBefore(s: Schedule, today: string): number {
  let n = 0;
  for (;;) {
    const d = nextAfterCount(s, n);
    if (!d || d >= today || n > 5000) return n;
    n++;
  }
}

export async function listRecurring(): Promise<Array<RecurringItem & { problem?: string }>> {
  const docs = await (await col()).find().sort({ paused: 1, nextDate: 1, createdAt: 1 }).toArray();
  return docs.map(toItem);
}

export async function getRecurring(id: string) {
  if (!ObjectId.isValid(id)) return null;
  const d = await (await col()).findOne({ _id: new ObjectId(id) });
  return d ? toItem(d) : null;
}

export async function createRecurring(input: RecurringInput, today: string, opts: { backfill: boolean }): Promise<string> {
  const count = opts.backfill ? 0 : countBefore(input.schedule, today);
  const _id = new ObjectId();
  await (await col()).insertOne({
    _id,
    ...clean(input),
    schedule: clean(input.schedule),
    nextDate: nextAfterCount(input.schedule, count),
    count,
    paused: false,
    createdAt: new Date(),
  });
  return _id.toHexString();
}

/**
 * Editing keeps the history: occurrences already posted stay, and the new schedule
 * continues from today (nothing in the past is re-posted).
 */
export async function updateRecurring(id: string, input: RecurringInput, today: string) {
  if (!ObjectId.isValid(id)) return;
  const c = await col();
  const existing = await c.findOne({ _id: new ObjectId(id) });
  if (!existing) throw new UserError("That repeating item no longer exists.");
  const scheduleChanged = JSON.stringify(clean(existing.schedule)) !== JSON.stringify(clean(input.schedule));
  const count = scheduleChanged ? countBefore(input.schedule, today) : existing.count;
  const $unset = Object.fromEntries(
    (["toAccountId", "toAmount", "categoryId", "payee", "note", "problem"] as const)
      .filter((k) => k === "problem" || input[k as keyof RecurringInput] === undefined || input[k as keyof RecurringInput] === "")
      .map((k) => [k, "" as const]),
  );
  await c.updateOne(
    { _id: existing._id },
    {
      $set: { ...clean(input), schedule: clean(input.schedule), count, nextDate: nextAfterCount(input.schedule, count) },
      $unset,
    },
  );
}

export async function setRecurringPaused(id: string, paused: boolean) {
  if (!ObjectId.isValid(id)) return;
  await (await col()).updateOne({ _id: new ObjectId(id) }, { $set: { paused }, $unset: { problem: "" } });
}

export async function deleteRecurring(id: string) {
  if (!ObjectId.isValid(id)) return;
  await (await col()).deleteOne({ _id: new ObjectId(id) });
}

/**
 * Atomically move an item past one occurrence. Only one caller can win each date,
 * so two open tabs never post the same salary twice.
 */
async function claim(d: RecurringDoc): Promise<boolean> {
  const next = nextAfterCount(d.schedule, d.count + 1);
  const res = await (await col()).updateOne(
    { _id: d._id, count: d.count, nextDate: d.nextDate },
    { $set: { count: d.count + 1, nextDate: next } },
  );
  return res.modifiedCount === 1;
}

async function post(d: RecurringDoc, date: string, settings: Settings, amount?: number) {
  const origin = { recurringId: d._id.toHexString(), recurringDate: date };
  // Paying a loan: split into the part that pays it down and the interest.
  if (d.kind === "transfer" && d.toAccountId && (await getAccount(d.toAccountId))?.type === "loan") {
    await createLoanPayment(
      { fromAccountId: d.accountId, loanAccountId: d.toAccountId, date, amount: amount ?? d.amount, payee: d.payee, note: d.note },
      settings,
      "recurring",
      origin,
    );
    return;
  }
  await createTransaction(
    {
      kind: d.kind,
      date,
      accountId: d.accountId,
      amount: amount ?? d.amount,
      toAccountId: d.toAccountId,
      toAmount: amount === undefined ? d.toAmount : undefined,
      categoryId: d.categoryId,
      payee: d.payee,
      note: d.note,
    },
    settings,
    "recurring",
    { recurringId: d._id.toHexString(), recurringDate: date },
  );
}

/**
 * Post every automatic occurrence that's due (today or earlier). Runs on page loads,
 * so the app catches up after days away; no background jobs needed.
 */
export async function processDueRecurring(settings: Settings, today: string): Promise<number> {
  const c = await col();
  const due = await c.find({ mode: "auto", paused: false, nextDate: { $ne: null, $lte: today } }).toArray();
  let posted = 0;
  for (let d of due) {
    for (let guard = 0; d.nextDate && d.nextDate <= today && guard < 400; guard++) {
      const date = d.nextDate;
      if (!(await claim(d))) break; // someone else got there first
      try {
        await post(d, date, settings);
        posted++;
      } catch (e) {
        const duplicate = (e as { code?: number }).code === 11000;
        if (!duplicate) {
          // Put the occurrence back and pause, so nothing is silently lost.
          await c.updateOne(
            { _id: d._id },
            {
              $set: {
                count: d.count,
                nextDate: date,
                paused: true,
                problem: e instanceof UserError ? e.message : "Couldn't add it automatically.",
              },
            },
          );
          break;
        }
      }
      d = { ...d, count: d.count + 1, nextDate: nextAfterCount(d.schedule, d.count + 1) };
    }
  }
  return posted;
}

/** Items in "ask me first" mode whose date has come. */
export async function waitingForConfirmation(today: string) {
  const docs = await (await col())
    .find({ mode: "confirm", paused: false, nextDate: { $ne: null, $lte: today } })
    .sort({ nextDate: 1 })
    .toArray();
  return docs.map(toItem);
}

/** Confirm (optionally with a different amount) or skip the waiting occurrence. */
export async function resolveOccurrence(
  id: string,
  expectedDate: string,
  settings: Settings,
  action: { type: "confirm"; amount?: number } | { type: "skip" },
) {
  if (!ObjectId.isValid(id)) throw new UserError("That repeating item no longer exists.");
  const d = await (await col()).findOne({ _id: new ObjectId(id) });
  if (!d || d.nextDate !== expectedDate) return; // already handled elsewhere
  if (!(await claim(d))) return;
  if (action.type === "skip") return;
  try {
    await post(d, expectedDate, settings, action.amount);
  } catch (e) {
    await (await col()).updateOne({ _id: d._id }, { $set: { count: d.count, nextDate: d.nextDate } });
    throw e;
  }
}
