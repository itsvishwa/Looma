import "server-only";
import { ObjectId, type Filter } from "mongodb";
import { getDb } from "./db";
import { getAccount } from "./accounts";
import { categoryExists } from "./categories";
import { rateTable } from "./fx";
import { UserError } from "./errors";
import { convertMinor, currencyName } from "@/lib/money";
import { rateBetween } from "@/lib/domain/fx";
import { postingsFor } from "@/lib/domain/postings";
import type { Posting, Transaction, TxKind } from "@/lib/domain/types";

interface TxDoc {
  _id: ObjectId;
  kind: TxKind;
  date: string;
  accountId: string;
  amount: number;
  currency: string;
  toAccountId?: string;
  toAmount?: number;
  toCurrency?: string;
  categoryId?: string;
  payee?: string;
  note?: string;
  postings: Posting[];
  baseAmount: number;
  baseCurrency: string;
  source: Transaction["source"];
  createdAt: Date;
  updatedAt: Date;
}

export interface TxInput {
  kind: TxKind;
  date: string;
  accountId: string;
  amount: number;
  toAccountId?: string;
  toAmount?: number;
  categoryId?: string;
  payee?: string;
  note?: string;
}

interface Settings {
  baseCurrency: string;
  fxOverrides: Record<string, number>;
}

async function col() {
  return (await getDb()).collection<TxDoc>("transactions");
}

function toTx(d: TxDoc): Transaction {
  return {
    id: d._id.toHexString(),
    kind: d.kind,
    date: d.date,
    accountId: d.accountId,
    amount: d.amount,
    currency: d.currency,
    toAccountId: d.toAccountId,
    toAmount: d.toAmount,
    toCurrency: d.toCurrency,
    categoryId: d.categoryId,
    payee: d.payee,
    note: d.note,
    postings: d.postings,
    baseAmount: d.baseAmount,
    baseCurrency: d.baseCurrency,
    source: d.source,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

/** Validate and turn user input into a stored document (without _id/timestamps). */
async function buildDoc(input: TxInput, settings: Settings) {
  const account = await getAccount(input.accountId);
  if (!account) throw new UserError("Please choose an account.");
  if (input.kind !== "adjustment" && input.amount <= 0) throw new UserError("Enter an amount above zero.");
  if (input.kind === "adjustment" && input.amount === 0) throw new UserError("The adjustment amount can't be zero.");

  let toCurrency: string | undefined;
  let toAmount: number | undefined;
  const table = await rateTable(settings.baseCurrency, settings.fxOverrides, input.date);

  if (input.kind === "transfer") {
    if (!input.toAccountId) throw new UserError("Choose where the money is going.");
    if (input.toAccountId === input.accountId) throw new UserError("Pick two different accounts.");
    const to = await getAccount(input.toAccountId);
    if (!to) throw new UserError("Choose where the money is going.");
    toCurrency = to.currency;
    if (to.currency === account.currency) {
      toAmount = input.amount;
    } else if (input.toAmount && input.toAmount > 0) {
      toAmount = input.toAmount;
    } else {
      const r = rateBetween(account.currency, to.currency, table);
      if (r === null) {
        throw new UserError(`Enter how much ${to.name} received. We don't have a rate for ${currencyName(account.currency)} → ${currencyName(to.currency)}.`);
      }
      toAmount = convertMinor(input.amount, account.currency, to.currency, r);
    }
  }

  let categoryId: string | undefined;
  if ((input.kind === "expense" || input.kind === "income") && input.categoryId) {
    if (!(await categoryExists(input.categoryId, input.kind))) throw new UserError("That category doesn't exist anymore.");
    categoryId = input.categoryId;
  }

  const rate = rateBetween(account.currency, settings.baseCurrency, table);
  if (rate === null) {
    throw new UserError(
      `We don't have an exchange rate for ${account.currency} yet. Add one in Settings → Exchange rates.`,
    );
  }
  const baseAmount = convertMinor(input.amount, account.currency, settings.baseCurrency, rate);

  const postings = postingsFor({ ...input, toAmount });
  const doc: Omit<TxDoc, "_id" | "createdAt" | "updatedAt" | "source"> = {
    kind: input.kind,
    date: input.date,
    accountId: input.accountId,
    amount: input.amount,
    currency: account.currency,
    postings,
    baseAmount,
    baseCurrency: settings.baseCurrency,
  };
  if (input.kind === "transfer") Object.assign(doc, { toAccountId: input.toAccountId, toAmount, toCurrency });
  if (categoryId) doc.categoryId = categoryId;
  if (input.payee?.trim()) doc.payee = input.payee.trim();
  if (input.note?.trim()) doc.note = input.note.trim();
  return doc;
}

export async function createTransaction(
  input: TxInput,
  settings: Settings,
  source: Transaction["source"] = "manual",
): Promise<string> {
  const doc = await buildDoc(input, settings);
  const _id = new ObjectId();
  const now = new Date();
  await (await col()).insertOne({ _id, ...doc, source, createdAt: now, updatedAt: now });
  return _id.toHexString();
}

export async function updateTransaction(id: string, input: TxInput, settings: Settings) {
  if (!ObjectId.isValid(id)) throw new UserError("That transaction no longer exists.");
  const doc = await buildDoc(input, settings);
  const c = await col();
  const existing = await c.findOne({ _id: new ObjectId(id) });
  if (!existing) throw new UserError("That transaction no longer exists.");
  await c.replaceOne(
    { _id: existing._id },
    { ...doc, source: existing.source, createdAt: existing.createdAt, updatedAt: new Date() },
  );
}

export async function deleteTransaction(id: string) {
  if (!ObjectId.isValid(id)) return;
  await (await col()).deleteOne({ _id: new ObjectId(id) });
}

export async function getTransaction(id: string): Promise<Transaction | null> {
  if (!ObjectId.isValid(id)) return null;
  const d = await (await col()).findOne({ _id: new ObjectId(id) });
  return d ? toTx(d) : null;
}

export interface TxFilter {
  accountId?: string;
  categoryId?: string;
  kind?: TxKind;
  from?: string;
  to?: string;
  q?: string;
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toMongoFilter(f: TxFilter): Filter<TxDoc> {
  const filter: Filter<TxDoc> = {};
  if (f.accountId) filter["postings.accountId"] = f.accountId;
  if (f.categoryId) filter.categoryId = f.categoryId;
  if (f.kind) filter.kind = f.kind;
  if (f.from || f.to) {
    filter.date = {};
    if (f.from) filter.date.$gte = f.from;
    if (f.to) filter.date.$lte = f.to;
  }
  if (f.q?.trim()) {
    const rx = new RegExp(escapeRegex(f.q.trim()), "i");
    filter.$or = [{ payee: rx }, { note: rx }];
  }
  return filter;
}

export async function listTransactions(
  filter: TxFilter = {},
  opts: { limit?: number; skip?: number } = {},
): Promise<{ items: Transaction[]; hasMore: boolean }> {
  const limit = opts.limit ?? 50;
  const docs = await (await col())
    .find(toMongoFilter(filter))
    .sort({ date: -1, createdAt: -1 })
    .skip(opts.skip ?? 0)
    .limit(limit + 1)
    .toArray();
  return { items: docs.slice(0, limit).map(toTx), hasMore: docs.length > limit };
}

/** Spending (expenses) per category in base currency for a date range. */
export async function spendByCategory(from: string, to: string): Promise<Array<{ categoryId: string | null; total: number }>> {
  const rows = await (await col())
    .aggregate<{ _id: string | null; total: number }>([
      { $match: { kind: "expense", date: { $gte: from, $lte: to } } },
      { $group: { _id: { $ifNull: ["$categoryId", null] }, total: { $sum: "$baseAmount" } } },
      { $sort: { total: -1 } },
    ])
    .toArray();
  return rows.map((r) => ({ categoryId: r._id, total: r.total }));
}

/** Total income and expense in base currency for a date range. */
export async function incomeExpense(from: string, to: string): Promise<{ income: number; expense: number }> {
  const rows = await (await col())
    .aggregate<{ _id: TxKind; total: number }>([
      { $match: { kind: { $in: ["income", "expense"] }, date: { $gte: from, $lte: to } } },
      { $group: { _id: "$kind", total: { $sum: "$baseAmount" } } },
    ])
    .toArray();
  const get = (k: TxKind) => rows.find((r) => r._id === k)?.total ?? 0;
  return { income: get("income"), expense: get("expense") };
}

export interface PayeeSuggestion {
  payee: string;
  kind: TxKind;
  categoryId?: string;
  accountId: string;
  amount: number;
}

/** Most recently used payees, with what they were last used with. Powers quick-add suggestions. */
export async function recentPayees(limit = 40): Promise<PayeeSuggestion[]> {
  const rows = await (await col())
    .aggregate<{ _id: string; payee: string; kind: TxKind; categoryId?: string; accountId: string; amount: number; date: string }>([
      { $match: { payee: { $exists: true, $ne: "" }, kind: { $in: ["expense", "income"] } } },
      { $sort: { date: -1, createdAt: -1 } },
      { $limit: 1000 },
      {
        $group: {
          _id: { $toLower: "$payee" },
          payee: { $first: "$payee" },
          kind: { $first: "$kind" },
          categoryId: { $first: "$categoryId" },
          accountId: { $first: "$accountId" },
          amount: { $first: "$amount" },
          date: { $first: "$date" },
          uses: { $sum: 1 },
        },
      },
      { $sort: { date: -1 } },
      { $limit: limit },
    ])
    .toArray();
  return rows.map(({ payee, kind, categoryId, accountId, amount }) => ({ payee, kind, categoryId, accountId, amount }));
}

/** The account most recently used for each kind of transaction (for smart quick-add defaults). */
export async function lastAccountByKind(): Promise<Partial<Record<TxKind, string>>> {
  const rows = await (await col())
    .aggregate<{ _id: TxKind; accountId: string }>([
      { $match: { kind: { $in: ["expense", "income", "transfer"] } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$kind", accountId: { $first: "$accountId" } } },
    ])
    .toArray();
  return Object.fromEntries(rows.map((r) => [r._id, r.accountId]));
}

export async function exportAllTransactions(): Promise<Transaction[]> {
  const docs = await (await col()).find().sort({ date: 1, createdAt: 1 }).toArray();
  return docs.map(toTx);
}
