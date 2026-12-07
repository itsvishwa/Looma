"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/server/auth";
import { getAccount } from "@/lib/server/accounts";
import { addInstallmentPlan, removeInstallmentPlan, settleInstallmentPlan } from "@/lib/server/cards";
import { createTransaction } from "@/lib/server/transactions";
import { UserError } from "@/lib/server/errors";
import { parseAmount } from "@/lib/money";
import { isIsoDate, todayIn } from "@/lib/domain/dates";
import { planFromPurchase } from "@/lib/domain/installments";
import type { FormState } from "./auth";

/** Add something bought on installments to a card, optionally recording the purchase too. */
export async function addInstallmentPlanAction(accountId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const card = await getAccount(accountId);
  if (!card?.card) return { error: "This card no longer exists." };
  const str = (k: string) => String(form.get(k) ?? "").trim();
  const fieldErrors: Record<string, string> = {};

  const name = str("name").slice(0, 60);
  if (!name) fieldErrors.name = "What did you buy?";
  const total = parseAmount(str("total"), card.currency);
  if (total === null || total <= 0) fieldErrors.total = "Enter the amount on installments.";
  const months = Number(str("months"));
  if (!Number.isInteger(months) || months < 2 || months > 120) fieldErrors.months = "Enter the number of months, e.g. 12.";
  const boughtOn = str("boughtOn");
  if (!isIsoDate(boughtOn)) fieldErrors.boughtOn = "Choose the date you bought it.";
  let monthly: number | undefined;
  if (str("monthly")) {
    const m = parseAmount(str("monthly"), card.currency);
    if (m === null || m <= 0) fieldErrors.monthly = "Enter the monthly amount, or leave it empty.";
    else monthly = m;
  }
  if (Object.keys(fieldErrors).length) return { fieldErrors };
  if (monthly !== undefined && monthly * (months - 1) >= total!) {
    return { fieldErrors: { monthly: "That monthly amount would pay it off before the last month." } };
  }

  const plan = planFromPurchase({
    id: randomUUID(),
    name,
    total: total!,
    months,
    monthly,
    statementDay: card.card.statementDay,
    boughtOn,
    trackedSince: card.openingDate,
  });
  try {
    // Spending counts when you swipe: the full price goes on the card now, the plan decides what each bill asks for.
    if (form.get("record") === "on" && boughtOn >= card.openingDate) {
      await createTransaction({ kind: "expense", date: boughtOn, accountId, amount: total!, payee: name, note: `${months} monthly installments` }, settings);
    }
    await addInstallmentPlan(accountId, plan);
  } catch (e) {
    return { error: e instanceof UserError ? e.message : "Couldn't save. Please try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `Added ${name}.` };
}

export async function settleInstallmentPlanAction(accountId: string, planId: string) {
  const settings = await requireOwner();
  await settleInstallmentPlan(accountId, planId, todayIn(settings.timeZone));
  revalidatePath("/", "layout");
}

export async function removeInstallmentPlanAction(accountId: string, planId: string) {
  await requireOwner();
  await removeInstallmentPlan(accountId, planId);
  revalidatePath("/", "layout");
}
