"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/server/auth";
import { getAccount } from "@/lib/server/accounts";
import {
  createRecurring,
  deleteRecurring,
  resolveOccurrence,
  setRecurringPaused,
  updateRecurring,
  type RecurringInput,
} from "@/lib/server/recurring";
import { processDueRecurring } from "@/lib/server/recurring";
import { UserError } from "@/lib/server/errors";
import { parseAmount } from "@/lib/money";
import { isIsoDate, todayIn } from "@/lib/domain/dates";
import type { FormState } from "./auth";

const schema = z.object({
  kind: z.enum(["expense", "income", "transfer"]),
  amount: z.string().min(1, "Enter an amount."),
  accountId: z.string().min(1, "Choose an account."),
  toAccountId: z.string().optional(),
  toAmount: z.string().optional(),
  categoryId: z.string().optional(),
  payee: z.string().trim().max(80).optional(),
  note: z.string().trim().max(280).optional(),
  freq: z.enum(["monthly", "weekly", "yearly", "days"]),
  interval: z.coerce.number().int().min(1, "Repeat at least every 1.").max(365, "That's a very long gap."),
  startDate: z.string().refine(isIsoDate, "Choose the first date."),
  ends: z.enum(["never", "count", "date"]),
  endAfter: z.string().optional(),
  endDate: z.string().optional(),
  mode: z.enum(["auto", "confirm"]),
  backfill: z.string().optional(),
});

async function parseForm(form: FormData): Promise<{ input?: RecurringInput; backfill?: boolean; error?: string }> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;
  const account = await getAccount(v.accountId);
  if (!account) return { error: "Choose an account." };
  const amount = parseAmount(v.amount, account.currency);
  if (amount === null || amount <= 0) return { error: "Enter an amount above zero." };

  let toAmount: number | undefined;
  if (v.kind === "transfer") {
    if (!v.toAccountId || v.toAccountId === v.accountId) return { error: "Choose where the money goes (a different account)." };
    const to = await getAccount(v.toAccountId);
    if (!to) return { error: "Choose where the money goes." };
    if (to.currency !== account.currency && v.toAmount?.trim()) {
      const t = parseAmount(v.toAmount, to.currency);
      if (t === null || t <= 0) return { error: `Enter how much ${to.name} receives.` };
      toAmount = t;
    }
  }

  let endAfter: number | undefined;
  let endDate: string | undefined;
  if (v.ends === "count") {
    endAfter = Number(v.endAfter);
    if (!Number.isInteger(endAfter) || endAfter < 1 || endAfter > 1000) return { error: "Enter how many times, e.g. 12." };
  } else if (v.ends === "date") {
    if (!v.endDate || !isIsoDate(v.endDate)) return { error: "Choose the last date." };
    if (v.endDate < v.startDate) return { error: "The last date is before the first one." };
    endDate = v.endDate;
  }

  return {
    backfill: v.backfill === "on",
    input: {
      kind: v.kind,
      accountId: v.accountId,
      toAccountId: v.kind === "transfer" ? v.toAccountId : undefined,
      amount,
      toAmount,
      categoryId: v.kind !== "transfer" && v.categoryId ? v.categoryId : undefined,
      payee: v.payee || undefined,
      note: v.note || undefined,
      mode: v.mode,
      schedule: { freq: v.freq, interval: v.interval, startDate: v.startDate, endAfter, endDate },
    },
  };
}

export async function createRecurringAction(_prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const { input, backfill, error } = await parseForm(form);
  if (!input) return { error };
  const today = todayIn(settings.timeZone);
  await createRecurring(input, today, { backfill: Boolean(backfill) });
  await processDueRecurring(settings, today);
  revalidatePath("/", "layout");
  redirect("/plan?saved=1#recurring");
}

export async function updateRecurringAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const { input, error } = await parseForm(form);
  if (!input) return { error };
  try {
    await updateRecurring(id, input, todayIn(settings.timeZone));
  } catch (e) {
    return { error: e instanceof UserError ? e.message : "Couldn't save. Please try again." };
  }
  revalidatePath("/", "layout");
  redirect("/plan?saved=1#recurring");
}

export async function setRecurringPausedAction(id: string, paused: boolean) {
  await requireOwner();
  await setRecurringPaused(id, paused);
  revalidatePath("/", "layout");
}

export async function deleteRecurringAction(id: string) {
  await requireOwner();
  await deleteRecurring(id);
  revalidatePath("/", "layout");
  redirect("/plan#recurring");
}

/** Confirm a waiting bill (optionally with this month's actual amount) or skip it. */
export async function resolveOccurrenceAction(id: string, date: string, currency: string, _prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const skip = form.get("intent") === "skip";
  let amount: number | undefined;
  if (!skip) {
    const raw = String(form.get("amount") ?? "").trim();
    if (raw) {
      const a = parseAmount(raw, currency);
      if (a === null || a <= 0) return { error: "Enter an amount above zero." };
      amount = a;
    }
  }
  try {
    await resolveOccurrence(id, date, settings, skip ? { type: "skip" } : { type: "confirm", amount });
  } catch (e) {
    return { error: e instanceof UserError ? e.message : "Couldn't save. Please try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: skip ? "Skipped" : "Added ✓" };
}
