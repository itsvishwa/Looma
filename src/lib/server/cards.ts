import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import { UserError } from "./errors";
import { accountPostings } from "./transactions";
import { cardCycle, statementHistory, type CardAccountInfo } from "@/lib/domain/statement";
import type { AccountWithBalance, InstallmentPlan } from "@/lib/domain/types";

/** Statement cycle and recent statements for a credit card account. */
export async function cardStatements(account: AccountWithBalance, today: string, history = 6) {
  if (account.type !== "credit_card" || !account.card) return null;
  const postings = await accountPostings(account.id);
  const info: CardAccountInfo = { openingBalance: account.openingBalance, openingDate: account.openingDate, card: account.card };
  return { cycle: cardCycle(info, postings, today), history: statementHistory(info, postings, today, history) };
}

// ——— Installment plans ———

async function accounts() {
  return (await getDb()).collection("accounts");
}

/** Add a plan to a card. */
export async function addInstallmentPlan(accountId: string, plan: InstallmentPlan) {
  if (!ObjectId.isValid(accountId)) throw new UserError("This card no longer exists.");
  const r = await (await accounts()).updateOne(
    { _id: new ObjectId(accountId), type: "credit_card", card: { $exists: true } },
    { $push: { "card.installments": plan } } as never,
  );
  if (r.matchedCount === 0) throw new UserError("This card no longer exists.");
}

/** Settle a plan early: from `date`, what was left is billed like normal spending. */
export async function settleInstallmentPlan(accountId: string, planId: string, date: string) {
  if (!ObjectId.isValid(accountId)) return;
  await (await accounts()).updateOne(
    { _id: new ObjectId(accountId), "card.installments.id": planId },
    { $set: { "card.installments.$.closedOn": date } },
  );
}

/** Remove a plan entered by mistake. */
export async function removeInstallmentPlan(accountId: string, planId: string) {
  if (!ObjectId.isValid(accountId)) return;
  await (await accounts()).updateOne({ _id: new ObjectId(accountId) }, { $pull: { "card.installments": { id: planId } } } as never);
}
