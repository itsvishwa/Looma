"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/server/auth";
import { createAccount, deleteAccount, getAccount, postingTotals, updateAccount, type AccountInput } from "@/lib/server/accounts";
import { createTransaction } from "@/lib/server/transactions";
import { UserError } from "@/lib/server/errors";
import { isValidCurrency, parseAmount } from "@/lib/money";
import { isIsoDate, todayIn } from "@/lib/domain/dates";
import { ACCOUNT_TYPES, SOFT_COLORS } from "@/lib/domain/types";
import type { FormState } from "./auth";

const day = z.coerce.number().int().min(1, "Pick a day from 1 to 31.").max(31, "Pick a day from 1 to 31.");

const accountSchema = z.object({
  type: z.enum(ACCOUNT_TYPES),
  name: z.string().trim().min(1, "Give it a name.").max(60),
  institution: z.string().trim().max(60).optional(),
  currency: z.string().refine(isValidCurrency, "Choose a currency."),
  balance: z.string().optional(),
  openingDate: z.string().refine(isIsoDate, "Choose a date."),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default(SOFT_COLORS[0]),
  includeInNetWorth: z.string().optional(),
  creditLimit: z.string().optional(),
  statementDay: z.string().optional(),
  dueDay: z.string().optional(),
  apr: z.string().optional(),
  minPct: z.string().optional(),
  minFloor: z.string().optional(),
});

function issuesToFields(issues: z.core.$ZodIssue[]): Record<string, string> {
  return Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message]));
}

function parseAccountForm(form: FormData): { input?: AccountInput; fieldErrors?: Record<string, string> } {
  const parsed = accountSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { fieldErrors: issuesToFields(parsed.error.issues) };
  const v = parsed.data;
  const fieldErrors: Record<string, string> = {};

  const rawBalance = v.balance?.trim() ? parseAmount(v.balance, v.currency) : 0;
  if (rawBalance === null) fieldErrors.balance = "That doesn't look like a number.";

  const input: AccountInput = {
    type: v.type,
    name: v.name,
    institution: v.institution || undefined,
    currency: v.currency,
    // For cards, users type what they owe as a positive number; we store debt as negative.
    openingBalance: v.type === "credit_card" ? -Math.abs(rawBalance ?? 0) : (rawBalance ?? 0),
    openingDate: v.openingDate,
    color: v.color,
    includeInNetWorth: v.includeInNetWorth === "on",
    card: undefined,
  };

  if (v.type === "credit_card") {
    const limit = v.creditLimit?.trim() ? parseAmount(v.creditLimit, v.currency) : null;
    if (limit === null || limit <= 0) fieldErrors.creditLimit = "Enter your card's credit limit.";
    const sd = day.safeParse(v.statementDay);
    const dd = day.safeParse(v.dueDay);
    if (!sd.success) fieldErrors.statementDay = "Pick a day from 1 to 31.";
    if (!dd.success) fieldErrors.dueDay = "Pick a day from 1 to 31.";
    let apr: number | undefined;
    if (v.apr?.trim()) {
      apr = Number(v.apr);
      if (!Number.isFinite(apr) || apr < 0 || apr > 100) fieldErrors.apr = "Enter a percentage like 24.";
    }
    let minPaymentPercent: number | undefined;
    if (v.minPct?.trim()) {
      minPaymentPercent = Number(v.minPct);
      if (!Number.isFinite(minPaymentPercent) || minPaymentPercent <= 0 || minPaymentPercent > 100) fieldErrors.minPct = "Enter a percentage like 5.";
    }
    let minPaymentFloor: number | undefined;
    if (v.minFloor?.trim()) {
      const f = parseAmount(v.minFloor, v.currency);
      if (f === null || f < 0) fieldErrors.minFloor = "Enter an amount, e.g. 1000.";
      else minPaymentFloor = f;
    }
    if (limit && sd.success && dd.success) {
      input.card = {
        creditLimit: limit,
        statementDay: sd.data,
        dueDay: dd.data,
        ...(apr !== undefined ? { apr } : {}),
        ...(minPaymentPercent !== undefined ? { minPaymentPercent } : {}),
        ...(minPaymentFloor !== undefined ? { minPaymentFloor } : {}),
      };
    }
  }
  if (Object.keys(fieldErrors).length) return { fieldErrors };
  return { input };
}

function refreshAll() {
  revalidatePath("/", "layout");
}

export async function createAccountAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const { input, fieldErrors } = parseAccountForm(form);
  if (!input) return { fieldErrors };
  const id = await createAccount(input);
  refreshAll();
  redirect(form.get("welcome") ? `/accounts?added=${id}` : `/accounts/${id}`);
}

export async function updateAccountAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const existing = await getAccount(id);
  if (!existing) return { error: "This account no longer exists." };
  const { input, fieldErrors } = parseAccountForm(form);
  if (!input) return { fieldErrors };
  if (input.currency !== existing.currency) {
    const totals = await postingTotals();
    if (totals[id] !== undefined) {
      return { fieldErrors: { currency: "This account already has transactions, so its currency can't change." } };
    }
  }
  if (input.type !== existing.type && (existing.type === "credit_card" || input.type === "credit_card")) {
    return { fieldErrors: { type: "You can't turn a card into a bank account (or the other way round). Create a new account instead." } };
  }
  await updateAccount(id, input);
  refreshAll();
  redirect(`/accounts/${id}`);
}

export async function setArchivedAction(id: string, archived: boolean) {
  await requireOwner();
  await updateAccount(id, { archived });
  refreshAll();
  redirect(archived ? "/accounts" : `/accounts/${id}`);
}

export async function deleteAccountAction(id: string): Promise<FormState> {
  await requireOwner();
  const res = await deleteAccount(id);
  if (!res.ok) return { error: res.reason };
  refreshAll();
  redirect("/accounts");
}

/** "My bank app says X": creates an adjustment so Looma matches reality. */
export async function reconcileAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const account = await getAccount(id);
  if (!account) return { error: "This account no longer exists." };
  let actual = parseAmount(String(form.get("actual") ?? ""), account.currency);
  if (actual === null) return { fieldErrors: { actual: "Enter the balance your bank shows." } };
  if (account.type === "credit_card") actual = -Math.abs(actual);
  const totals = await postingTotals();
  const current = account.openingBalance + (totals[id] ?? 0);
  const diff = actual - current;
  if (diff === 0) return { ok: true, message: "All good. Looma already matches your bank. ✨" };
  try {
    await createTransaction(
      { kind: "adjustment", date: todayIn(settings.timeZone), accountId: id, amount: diff, note: "Balance check" },
      settings,
    );
  } catch (e) {
    return { error: e instanceof UserError ? e.message : "Something went wrong. Please try again." };
  }
  refreshAll();
  return { ok: true, message: "Updated. Looma now matches your bank." };
}
