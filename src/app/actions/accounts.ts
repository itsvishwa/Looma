"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/server/auth";
import { createAccount, deleteAccount, getAccount, postingTotals, updateAccount, type AccountInput } from "@/lib/server/accounts";
import { createTransaction } from "@/lib/server/transactions";
import { UserError } from "@/lib/server/errors";
import { isValidCurrency, parseAmount } from "@/lib/money";
import { formatDate, isIsoDate, todayIn } from "@/lib/domain/dates";
import { ACCOUNT_TYPES, SOFT_COLORS, isDebtAccount } from "@/lib/domain/types";
import { emiFor, scheduledBalance } from "@/lib/domain/loan";
import { planFromRemaining } from "@/lib/domain/installments";
import type { InstallmentPlan } from "@/lib/domain/types";
import { randomUUID } from "node:crypto";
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
  // An installment plan already on the card (new cards only)
  hasPlan: z.string().optional(),
  planName: z.string().optional(),
  planMonthly: z.string().optional(),
  planLeft: z.string().optional(),
  planExact: z.string().optional(),
  // Loans
  loanPrincipal: z.string().optional(),
  loanRate: z.string().optional(),
  rateType: z.enum(["reducing", "flat"]).optional(),
  tenure: z.string().optional(),
  firstPayment: z.string().optional(),
  emi: z.string().optional(),
  payFrom: z.string().optional(),
  // Fixed deposits
  fdRate: z.string().optional(),
  compounding: z.enum(["monthly", "quarterly", "yearly", "maturity"]).optional(),
  maturityDate: z.string().optional(),
  payout: z.string().optional(),
  autoRenew: z.string().optional(),
  fundedFrom: z.string().optional(),
});

function issuesToFields(issues: z.core.$ZodIssue[]): Record<string, string> {
  return Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message]));
}

function rate(v: string | undefined, key: string, fieldErrors: Record<string, string>, required = true): number | undefined {
  if (!v?.trim()) {
    if (required) fieldErrors[key] = "Enter the interest rate, e.g. 12.5.";
    return undefined;
  }
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 100) {
    fieldErrors[key] = "Enter a percentage like 12.5.";
    return undefined;
  }
  return n;
}

function parseAccountForm(form: FormData): { input?: AccountInput; fieldErrors?: Record<string, string>; fundedFrom?: string } {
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
    // For cards and loans, users type what they owe as a positive number; we store debt as negative.
    openingBalance: isDebtAccount(v.type) ? -Math.abs(rawBalance ?? 0) : (rawBalance ?? 0),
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
    // Part of what's owed may be an installment plan that's billed a month at a time.
    let plan: InstallmentPlan | undefined;
    if (v.hasPlan === "on" && sd.success) {
      const monthly = v.planMonthly?.trim() ? parseAmount(v.planMonthly, v.currency) : null;
      const left = Number(v.planLeft);
      const exact = v.planExact?.trim() ? parseAmount(v.planExact, v.currency) : undefined;
      if (monthly === null || monthly <= 0) fieldErrors.planMonthly = "Enter the monthly installment.";
      if (!Number.isInteger(left) || left < 1 || left > 120) fieldErrors.planLeft = "How many are still to come? e.g. 9";
      if (exact === null || (exact !== undefined && exact <= 0)) fieldErrors.planExact = "Enter an amount, or leave it empty.";
      const owed = Math.abs(rawBalance ?? 0);
      const toCome = exact ?? (monthly ?? 0) * (Number.isInteger(left) ? left : 0);
      if (monthly && monthly > 0 && toCome > owed) fieldErrors.planExact = "That's more than you owe on the card. Check the amount you owe above.";
      if (monthly && monthly > 0 && Number.isInteger(left) && left >= 1 && exact !== null && !fieldErrors.planExact) {
        plan = planFromRemaining({
          id: randomUUID(),
          name: v.planName?.trim().slice(0, 60) || "Installment plan",
          monthly,
          left,
          exactTotal: exact,
          statementDay: sd.data,
          asOf: v.openingDate,
        });
      }
    }
    if (limit && sd.success && dd.success) {
      input.card = {
        creditLimit: limit,
        statementDay: sd.data,
        dueDay: dd.data,
        ...(apr !== undefined ? { apr } : {}),
        ...(minPaymentPercent !== undefined ? { minPaymentPercent } : {}),
        ...(minPaymentFloor !== undefined ? { minPaymentFloor } : {}),
        ...(plan ? { installments: [plan] } : {}),
      };
    }
  }
  if (v.type === "loan") {
    const principal = v.loanPrincipal?.trim() ? parseAmount(v.loanPrincipal, v.currency) : null;
    if (principal === null || principal <= 0) fieldErrors.loanPrincipal = "Enter how much you borrowed.";
    const annualRate = rate(v.loanRate, "loanRate", fieldErrors);
    const tenureMonths = Number(v.tenure);
    if (!Number.isInteger(tenureMonths) || tenureMonths < 1 || tenureMonths > 600) fieldErrors.tenure = "Enter the number of months, e.g. 60.";
    if (!v.firstPayment || !isIsoDate(v.firstPayment)) fieldErrors.firstPayment = "Choose the date of the first payment.";
    let emi: number | null | undefined;
    if (v.emi?.trim()) {
      emi = parseAmount(v.emi, v.currency);
      if (emi === null || emi <= 0) fieldErrors.emi = "Enter the monthly payment, or leave it empty to work it out.";
    }
    if (principal && annualRate !== undefined && !fieldErrors.tenure && !fieldErrors.firstPayment && !fieldErrors.emi) {
      const rateType = v.rateType ?? "reducing";
      const terms = { principal, annualRate, rateType, tenureMonths };
      input.loan = {
        ...terms,
        firstPaymentDate: v.firstPayment!,
        emi: emi ?? emiFor(terms),
        ...(v.payFrom ? { payFromAccountId: v.payFrom } : {}),
      };
      if (!v.balance?.trim()) input.openingBalance = -scheduledBalance(input.loan, v.openingDate);
    }
  }

  let fundedFrom: string | undefined;
  if (v.type === "fixed_deposit") {
    const annualRate = rate(v.fdRate, "fdRate", fieldErrors);
    if (!v.maturityDate || !isIsoDate(v.maturityDate) || v.maturityDate <= v.openingDate) fieldErrors.maturityDate = "Choose a maturity date after the start date.";
    if (!rawBalance || rawBalance <= 0) fieldErrors.balance = "Enter the amount you deposited.";
    if (annualRate !== undefined && !fieldErrors.maturityDate && rawBalance && rawBalance > 0) {
      input.fd = {
        principal: rawBalance,
        annualRate,
        compounding: v.compounding ?? "maturity",
        startDate: v.openingDate,
        maturityDate: v.maturityDate!,
        autoRenew: v.autoRenew === "on",
        ...(v.payout ? { payoutAccountId: v.payout } : {}),
      };
      // "Paid from my bank": the deposit starts at zero and a transfer moves the money in.
      if (v.fundedFrom) {
        fundedFrom = v.fundedFrom;
        input.openingBalance = 0;
      }
    }
  }
  if (Object.keys(fieldErrors).length) return { fieldErrors };
  return { input, fundedFrom };
}

function refreshAll() {
  revalidatePath("/", "layout");
}

export async function createAccountAction(_prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const { input, fieldErrors, fundedFrom } = parseAccountForm(form);
  if (!input) return { fieldErrors };
  const source = fundedFrom ? await getAccount(fundedFrom) : null;
  if (fundedFrom && !source) return { fieldErrors: { fundedFrom: "Choose the account the money came from." } };
  // The source's starting balance in Looma already reflects money that left it before that date.
  if (source && input.fd && input.fd.startDate < source.openingDate) {
    return {
      fieldErrors: {
        fundedFrom: `${source.name}'s balance in Looma starts on ${formatDate(source.openingDate, { day: "numeric", month: "short", year: "numeric" })}, after this deposit began, so the money had already left it. Choose "It's already accounted for".`,
      },
    };
  }
  const id = await createAccount(input);
  if (source && input.fd) {
    try {
      await createTransaction(
        { kind: "transfer", accountId: source.id, toAccountId: id, amount: input.fd.principal, date: input.fd.startDate, payee: `Opened ${input.name}` },
        settings,
      );
    } catch (e) {
      // Keep the deposit, with the money in it, even if the transfer couldn't be made.
      await updateAccount(id, { openingBalance: input.fd.principal });
      console.error("FD funding transfer failed", e);
    }
  }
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
  const simple = (t: string) => t === "bank" || t === "cash";
  if (input.type !== existing.type && !(simple(input.type) && simple(existing.type))) {
    return { fieldErrors: { type: "This kind of account can't be changed into another kind. Create a new account instead." } };
  }
  // Installment plans are managed on the card's page; editing the card keeps them.
  if (input.card) {
    if (existing.card?.installments?.length) input.card.installments = existing.card.installments;
    else delete input.card.installments;
  }
  // Editing a deposit's details doesn't move money in again.
  if (input.fd && existing.fd) input.openingBalance = existing.openingBalance;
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
  if (isDebtAccount(account.type)) actual = -Math.abs(actual);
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
