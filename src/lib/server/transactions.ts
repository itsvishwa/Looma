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
import type { PersonRole, Posting, Transaction, TxKind } from "@/lib/domain/types";
import { kindForRole } from "@/lib/domain/types";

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
  recurringId?: string;
  /** The schedule date this posting is for (unique per recurring item). */
  recurringDate?: string;
  importBatchId?: string;
  importFingerprint?: string;
  personId?: string;
  personRole?: PersonRole;
  loanId?: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Extra bookkeeping stored with automated transactions. */
export interface TxOrigin {
  recurringId?: string;
  recurringDate?: string;
  importBatchId?: string;
  importFingerprint?: string;
  /** The interest half of a loan payment. */
  loanId?: string;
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
  /** Required for lend / borrow. */
  personId?: string;
  personRole?: PersonRole;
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
    ...(d.recurringId ? { recurringId: d.recurringId } : {}),
    ...(d.importBatchId ? { importBatchId: d.importBatchId } : {}),
    ...(d.personId ? { personId: d.personId, personRole: d.personRole } : {}),
    ...(d.loanId ? { loanId: d.loanId } : {}),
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

  if (input.kind === "lend" || input.kind === "borrow") {
    if (!input.personId || !input.personRole) throw new UserError("Choose who it's with.");
    if (kindForRole(input.personRole) !== input.kind) throw new UserError("That doesn't match lending or borrowing.");
    const person = ObjectId.isValid(input.personId)
      ? await (await getDb()).collection("people").findOne({ _id: new ObjectId(input.personId) })
      : null;
    if (!person) throw new UserError("That person isn't in Looma anymore.");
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
  if (input.kind === "lend" || input.kind === "borrow") Object.assign(doc, { personId: input.personId, personRole: input.personRole });
  return doc;
}

export async function createTransaction(
  input: TxInput,
  settings: Settings,
  source: Transaction["source"] = "manual",
  origin: TxOrigin = {},
): Promise<string> {
  const doc = await buildDoc(input, settings);
  const _id = new ObjectId();
  const now = new Date();
  const extra = Object.fromEntries(Object.entries(origin).filter(([, v]) => v !== undefined));
  await (await col()).insertOne({ _id, ...doc, ...extra, source, createdAt: now, updatedAt: now });
  return _id.toHexString();
}

export async function updateTransaction(id: string, input: TxInput, settings: Settings) {
  if (!ObjectId.isValid(id)) throw new UserError("That transaction no longer exists.");
  const doc = await buildDoc(input, settings);
  const c = await col();
  const existing = await c.findOne({ _id: new ObjectId(id) });
  if (!existing) throw new UserError("That transaction no longer exists.");
  // Keep where it came from (recurring item, import batch) when it's edited.
  const { recurringId, recurringDate, importBatchId, importFingerprint, loanId } = existing;
  const origin = Object.fromEntries(
    Object.entries({ recurringId, recurringDate, importBatchId, importFingerprint, loanId }).filter(([, v]) => v !== undefined),
  );
  await c.replaceOne(
    { _id: existing._id },
    { ...doc, ...origin, source: existing.source, createdAt: existing.createdAt, updatedAt: new Date() },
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
  recurringId?: string;
  importBatchId?: string;
  personId?: string;
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toMongoFilter(f: TxFilter): Filter<TxDoc> {
  const filter: Filter<TxDoc> = {};
  if (f.accountId) filter["postings.accountId"] = f.accountId;
  if (f.categoryId) filter.categoryId = f.categoryId;
  if (f.kind) filter.kind = f.kind;
  if (f.recurringId) filter.recurringId = f.recurringId;
  if (f.importBatchId) filter.importBatchId = f.importBatchId;
  if (f.personId) filter.personId = f.personId;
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

/** Every dated change to one account's balance (for card statement maths). */
export async function accountPostings(accountId: string): Promise<Array<{ date: string; amount: number }>> {
  const rows = await (await col())
    .aggregate<{ date: string; amount: number }>([
      { $match: { "postings.accountId": accountId } },
      { $unwind: "$postings" },
      { $match: { "postings.accountId": accountId } },
      { $project: { _id: 0, date: 1, amount: "$postings.amount" } },
      { $sort: { date: 1 } },
    ])
    .toArray();
  return rows;
}

/** Spending per category per month ("YYYY-MM"), base currency, for a month range. */
export async function spendByCategoryMonth(
  fromMonth: string,
  toMonth: string,
): Promise<Record<string, Record<string, number>>> {
  const rows = await (await col())
    .aggregate<{ _id: { c: string | null; m: string }; total: number }>([
      { $match: { kind: "expense", date: { $gte: `${fromMonth}-01`, $lte: `${toMonth}-31` } } },
      { $group: { _id: { c: { $ifNull: ["$categoryId", null] }, m: { $substrBytes: ["$date", 0, 7] } }, total: { $sum: "$baseAmount" } } },
    ])
    .toArray();
  const out: Record<string, Record<string, number>> = {};
  for (const r of rows) {
    const key = r._id.c ?? "none";
    (out[key] ??= {})[r._id.m] = r.total;
  }
  return out;
}

/** Which of these import fingerprints already exist. */
export async function existingFingerprints(fps: string[]): Promise<Set<string>> {
  if (fps.length === 0) return new Set();
  const docs = await (await col())
    .find({ importFingerprint: { $in: fps } }, { projection: { importFingerprint: 1 } })
    .toArray();
  return new Set(docs.map((d) => d.importFingerprint!));
}

/** Postings on an account in a date range, for spotting entries you already typed in by hand. */
export async function postingsBetween(
  accountId: string,
  from: string,
  to: string,
): Promise<Array<{ id: string; date: string; amount: number; payee?: string }>> {
  const docs = await (await col())
    .find({ "postings.accountId": accountId, date: { $gte: from, $lte: to } })
    .project<{ _id: ObjectId; date: string; payee?: string; postings: Posting[] }>({ date: 1, payee: 1, postings: 1 })
    .toArray();
  return docs.map((d) => ({
    id: d._id.toHexString(),
    date: d.date,
    payee: d.payee,
    amount: d.postings.filter((p) => p.accountId === accountId).reduce((s, p) => s + p.amount, 0),
  }));
}

export async function deleteImportBatch(batchId: string): Promise<number> {
  const res = await (await col()).deleteMany({ importBatchId: batchId });
  return res.deletedCount;
}

/** Uncategorised income/expenses (for applying a new rule to the past). */
export async function uncategorised(): Promise<Array<{ id: string; kind: TxKind; payee?: string; amount: number }>> {
  const docs = await (await col())
    .find({ kind: { $in: ["expense", "income"] }, categoryId: { $exists: false }, payee: { $exists: true } })
    .project<{ _id: ObjectId; kind: TxKind; payee?: string; amount: number }>({ kind: 1, payee: 1, amount: 1 })
    .toArray();
  return docs.map((d) => ({ id: d._id.toHexString(), kind: d.kind, payee: d.payee, amount: d.amount }));
}

export async function setCategories(updates: Array<{ id: string; categoryId?: string; payee?: string }>) {
  if (updates.length === 0) return;
  await (await col()).bulkWrite(
    updates.map((u) => ({
      updateOne: {
        filter: { _id: new ObjectId(u.id) },
        update: { $set: { ...(u.categoryId ? { categoryId: u.categoryId } : {}), ...(u.payee ? { payee: u.payee } : {}), updatedAt: new Date() } },
      },
    })),
  );
}

// ——— Phase 3 ———

/** Each person's balance in base currency: positive = they owe you. */
export async function personBalances(): Promise<Record<string, number>> {
  const rows = await (await col())
    .aggregate<{ _id: string; total: number }>([
      { $match: { kind: { $in: ["lend", "borrow"] }, personId: { $exists: true } } },
      { $group: { _id: "$personId", total: { $sum: { $cond: [{ $eq: ["$kind", "lend"] }, "$baseAmount", { $multiply: ["$baseAmount", -1] }] } } } },
    ])
    .toArray();
  return Object.fromEntries(rows.map((r) => [r._id, r.total]));
}

/** Interest paid on a loan so far (in the paying account's currency, which matches the loan). */
export async function loanInterestPaid(loanId: string): Promise<number> {
  const [row] = await (await col())
    .aggregate<{ total: number }>([{ $match: { loanId, kind: "expense" } }, { $group: { _id: null, total: { $sum: "$amount" } } }])
    .toArray();
  return row?.total ?? 0;
}

/** Sum of postings per account per month: { accountId: { "YYYY-MM": total } }. */
export async function monthlyPostingTotals(): Promise<Record<string, Record<string, number>>> {
  const rows = await (await col())
    .aggregate<{ _id: { a: string; m: string }; total: number }>([
      { $unwind: "$postings" },
      { $group: { _id: { a: "$postings.accountId", m: { $substrBytes: ["$date", 0, 7] } }, total: { $sum: "$postings.amount" } } },
    ])
    .toArray();
  const out: Record<string, Record<string, number>> = {};
  for (const r of rows) (out[r._id.a] ??= {})[r._id.m] = r.total;
  return out;
}

/** The account a card (or loan) is usually paid from: the source of the latest transfer into it. */
export async function usualPaymentSource(accountId: string): Promise<string | undefined> {
  const d = await (await col()).find({ kind: "transfer", toAccountId: accountId }).sort({ date: -1 }).limit(1).next();
  return d?.accountId;
}
