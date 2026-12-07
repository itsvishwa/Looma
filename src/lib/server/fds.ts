import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import { getAccount } from "./accounts";
import { listCategories } from "./categories";
import { accountPostings, createTransaction } from "./transactions";
import { UserError } from "./errors";
import { maturityValue, termMonths } from "@/lib/domain/fd";
import { addMonths } from "@/lib/domain/dates";
import type { FdDetails } from "@/lib/domain/types";

interface Settings {
  baseCurrency: string;
  fxOverrides: Record<string, number>;
}

async function interestIncomeCategory(): Promise<string | undefined> {
  const cats = await listCategories();
  return cats.find((c) => c.kind === "income" && /interest/i.test(c.name))?.id;
}

async function postInterest(accountId: string, name: string, fd: FdDetails, settings: Settings): Promise<number> {
  const interest = maturityValue(fd) - fd.principal;
  if (interest > 0) {
    await createTransaction(
      { kind: "income", accountId, amount: interest, date: fd.maturityDate, categoryId: await interestIncomeCategory(), payee: name, note: "Interest at maturity" },
      settings,
    );
  }
  return interest;
}

async function balanceOf(accountId: string, opening: number) {
  return (await accountPostings(accountId)).reduce((s, p) => s + p.amount, opening);
}

/** Matured: add the interest, move everything to the payout account and archive the deposit. */
export async function closeFd(id: string, payoutAccountId: string, settings: Settings) {
  const acc = await getAccount(id);
  if (!acc?.fd || acc.type !== "fixed_deposit") throw new UserError("That deposit no longer exists.");
  const fd = acc.fd;
  const payout = await getAccount(payoutAccountId);
  if (!payout || payout.id === id) throw new UserError("Choose where the money went.");
  // Claim it first, so a double tap can't pay the interest twice.
  const claimed = await (await getDb())
    .collection("accounts")
    .updateOne({ _id: new ObjectId(id), archived: false, "fd.maturityDate": fd.maturityDate }, { $set: { archived: true } });
  if (claimed.modifiedCount !== 1) return;
  await postInterest(id, acc.name, fd, settings);
  const total = await balanceOf(id, acc.openingBalance);
  if (total > 0) {
    await createTransaction(
      { kind: "transfer", accountId: id, toAccountId: payout.id, amount: total, date: fd.maturityDate, payee: `${acc.name} matured` },
      settings,
    );
  }
}

/** Matured: add the interest and lock the whole amount again for the same term. */
export async function renewFd(id: string, settings: Settings, newRate?: number) {
  const acc = await getAccount(id);
  if (!acc?.fd || acc.type !== "fixed_deposit") throw new UserError("That deposit no longer exists.");
  const fd = acc.fd;
  const interest = maturityValue(fd) - fd.principal;
  const before = await balanceOf(id, acc.openingBalance);
  const next: FdDetails = {
    ...fd,
    principal: before + Math.max(0, interest),
    annualRate: newRate ?? fd.annualRate,
    startDate: fd.maturityDate,
    maturityDate: addMonths(fd.maturityDate, termMonths(fd)),
  };
  const claimed = await (await getDb())
    .collection("accounts")
    .updateOne({ _id: new ObjectId(id), "fd.maturityDate": fd.maturityDate }, { $set: { fd: next } });
  if (claimed.modifiedCount !== 1) return;
  await postInterest(id, acc.name, fd, settings);
}
