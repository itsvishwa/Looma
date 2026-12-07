"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/server/auth";
import { getAccount } from "@/lib/server/accounts";
import { createTransaction, deleteTransaction, updateTransaction, type TxInput } from "@/lib/server/transactions";
import { createLoanPayment } from "@/lib/server/loans";
import { UserError } from "@/lib/server/errors";
import { parseAmount } from "@/lib/money";
import { isIsoDate } from "@/lib/domain/dates";
import type { FormState } from "./auth";

const schema = z.object({
  kind: z.enum(["expense", "income", "transfer"]),
  amount: z.string().min(1, "Enter an amount."),
  accountId: z.string().min(1, "Choose an account."),
  toAccountId: z.string().optional(),
  toAmount: z.string().optional(),
  categoryId: z.string().optional(),
  payee: z.string().max(80).optional(),
  note: z.string().max(280).optional(),
  date: z.string().refine(isIsoDate, "Choose a date."),
});

async function parseTxForm(form: FormData): Promise<{ input?: TxInput; error?: string }> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;
  const account = await getAccount(v.accountId);
  if (!account) return { error: "Choose an account." };
  const amount = parseAmount(v.amount, account.currency);
  if (amount === null || amount <= 0) return { error: "Enter an amount above zero." };

  let toAmount: number | undefined;
  if (v.kind === "transfer") {
    if (!v.toAccountId) return { error: "Choose where the money is going." };
    const to = await getAccount(v.toAccountId);
    if (!to) return { error: "Choose where the money is going." };
    if (to.currency !== account.currency && v.toAmount?.trim()) {
      const t = parseAmount(v.toAmount, to.currency);
      if (t === null || t <= 0) return { error: `Enter how much ${to.name} received.` };
      toAmount = t;
    }
  }
  return {
    input: {
      kind: v.kind,
      date: v.date,
      accountId: v.accountId,
      amount,
      toAccountId: v.kind === "transfer" ? v.toAccountId : undefined,
      toAmount,
      categoryId: v.kind !== "transfer" && v.categoryId ? v.categoryId : undefined,
      payee: v.payee,
      note: v.note,
    },
  };
}

function safeReturn(to: FormDataEntryValue | null): string {
  const s = typeof to === "string" ? to : "/";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

function withSaved(path: string): string {
  return path + (path.includes("?") ? "&" : "?") + "saved=1";
}

export async function createTransactionAction(_prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const { input, error } = await parseTxForm(form);
  if (!input) return { error };
  try {
    const to = input.kind === "transfer" && input.toAccountId ? await getAccount(input.toAccountId) : null;
    if (to?.type === "loan") {
      // Paying a loan: the interest part is an expense, the rest pays the loan down.
      await createLoanPayment(
        { fromAccountId: input.accountId, loanAccountId: to.id, date: input.date, amount: input.amount, payee: input.payee, note: input.note },
        settings,
      );
    } else {
      await createTransaction(input, settings);
    }
  } catch (e) {
    return { error: e instanceof UserError ? e.message : "Couldn't save. Please try again." };
  }
  revalidatePath("/", "layout");
  if (form.get("then") === "again") return { ok: true, message: "Saved ✓" };
  redirect(withSaved(safeReturn(form.get("returnTo"))));
}

export async function updateTransactionAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const { input, error } = await parseTxForm(form);
  if (!input) return { error };
  try {
    await updateTransaction(id, input, settings);
  } catch (e) {
    return { error: e instanceof UserError ? e.message : "Couldn't save. Please try again." };
  }
  revalidatePath("/", "layout");
  redirect(withSaved(safeReturn(form.get("returnTo"))));
}

export async function deleteTransactionAction(id: string, returnTo: string) {
  await requireOwner();
  await deleteTransaction(id);
  revalidatePath("/", "layout");
  redirect(safeReturn(returnTo));
}
