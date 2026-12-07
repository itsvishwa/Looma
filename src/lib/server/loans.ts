import "server-only";
import { getAccount, updateAccount } from "./accounts";
import { listCategories } from "./categories";
import { accountPostings, createTransaction, type TxOrigin } from "./transactions";
import { UserError } from "./errors";
import { splitPayment } from "@/lib/domain/loan";
import type { Transaction } from "@/lib/domain/types";

interface Settings {
  baseCurrency: string;
  fxOverrides: Record<string, number>;
}

/** What's owed on a loan on a given date (positive minor units). */
export async function loanOutstandingOn(loanAccountId: string, date: string): Promise<number> {
  const loan = await getAccount(loanAccountId);
  if (!loan) return 0;
  const postings = await accountPostings(loanAccountId);
  const balance = postings.filter((p) => p.date <= date).reduce((s, p) => s + p.amount, loan.openingBalance);
  return Math.max(0, -balance);
}

async function interestCategory(): Promise<string | undefined> {
  const cats = await listCategories();
  return cats.find((c) => c.kind === "expense" && /interest/i.test(c.name))?.id;
}

/**
 * A loan payment is two entries: the part that pays the loan down (a transfer, not spending)
 * and the interest (an expense). The split uses what was owed on the payment date.
 */
export async function createLoanPayment(
  input: { fromAccountId: string; loanAccountId: string; date: string; amount: number; payee?: string; note?: string },
  settings: Settings,
  source: Transaction["source"] = "manual",
  origin: TxOrigin = {},
): Promise<{ principal: number; interest: number }> {
  const [loan, from] = await Promise.all([getAccount(input.loanAccountId), getAccount(input.fromAccountId)]);
  if (!loan || loan.type !== "loan") throw new UserError("That loan no longer exists.");
  if (!from) throw new UserError("Choose the account you paid from.");
  if (input.amount <= 0) throw new UserError("Enter an amount above zero.");
  const transfer = { kind: "transfer" as const, accountId: from.id, toAccountId: loan.id, date: input.date, payee: input.payee, note: input.note };

  // Different currencies, or no loan terms: keep it a plain transfer.
  if (!loan.loan || from.currency !== loan.currency) {
    await createTransaction({ ...transfer, amount: input.amount }, settings, source, origin);
    return { principal: input.amount, interest: 0 };
  }
  const outstanding = await loanOutstandingOn(loan.id, input.date);
  const { interest, principal } = splitPayment(outstanding, input.amount, loan.loan);
  // The principal part goes first: if this is a repeating payment that already ran, it fails here, before anything is added.
  if (principal > 0) await createTransaction({ ...transfer, amount: principal }, settings, source, origin);
  if (interest > 0) {
    await createTransaction(
      { kind: "expense", accountId: from.id, amount: interest, date: input.date, categoryId: await interestCategory(), payee: loan.name, note: "Loan interest" },
      settings,
      source,
      principal > 0 ? { loanId: loan.id } : { ...origin, loanId: loan.id },
    );
  }
  return { principal, interest };
}

export async function setLoanPayFrom(loanAccountId: string, payFromAccountId: string | undefined) {
  const loan = await getAccount(loanAccountId);
  if (!loan?.loan) return;
  await updateAccount(loanAccountId, { loan: { ...loan.loan, payFromAccountId } });
}
