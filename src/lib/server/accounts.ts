import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import { rateTable } from "./fx";
import { convertMinor } from "@/lib/money";
import { rateBetween } from "@/lib/domain/fx";
import type { Account, AccountType, AccountWithBalance, CardDetails, FdDetails, LoanDetails } from "@/lib/domain/types";

interface AccountDoc {
  _id: ObjectId;
  name: string;
  type: AccountType;
  currency: string;
  openingBalance: number;
  openingDate: string;
  institution?: string;
  color: string;
  includeInNetWorth: boolean;
  archived: boolean;
  card?: CardDetails;
  loan?: LoanDetails;
  fd?: FdDetails;
  order: number;
  createdAt: Date;
}

export type AccountInput = Omit<Account, "id" | "createdAt" | "archived">;

async function col() {
  return (await getDb()).collection<AccountDoc>("accounts");
}

function toAccount(d: AccountDoc): Account {
  return {
    id: d._id.toHexString(),
    name: d.name,
    type: d.type,
    currency: d.currency,
    openingBalance: d.openingBalance,
    openingDate: d.openingDate,
    institution: d.institution,
    color: d.color,
    includeInNetWorth: d.includeInNetWorth,
    archived: d.archived,
    card: d.card,
    ...(d.loan ? { loan: d.loan } : {}),
    ...(d.fd ? { fd: d.fd } : {}),
    createdAt: d.createdAt.toISOString(),
  };
}

export async function listAccounts(opts: { includeArchived?: boolean } = {}): Promise<Account[]> {
  const docs = await (await col())
    .find(opts.includeArchived ? {} : { archived: false })
    .sort({ archived: 1, order: 1, createdAt: 1 })
    .toArray();
  return docs.map(toAccount);
}

export async function getAccount(id: string): Promise<Account | null> {
  if (!ObjectId.isValid(id)) return null;
  const d = await (await col()).findOne({ _id: new ObjectId(id) });
  return d ? toAccount(d) : null;
}

export async function createAccount(input: AccountInput): Promise<string> {
  const c = await col();
  const _id = new ObjectId();
  const count = await c.countDocuments();
  await c.insertOne({ _id, ...input, archived: false, order: count, createdAt: new Date() });
  return _id.toHexString();
}

export async function updateAccount(id: string, input: Partial<AccountInput> & { archived?: boolean }) {
  if (!ObjectId.isValid(id)) return;
  const $unset: Record<string, ""> = {};
  const $set: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) $unset[k] = "";
    else $set[k] = v;
  }
  await (await col()).updateOne({ _id: new ObjectId(id) }, { $set, ...(Object.keys($unset).length ? { $unset } : {}) });
}

export async function deleteAccount(id: string): Promise<{ ok: boolean; reason?: string }> {
  if (!ObjectId.isValid(id)) return { ok: false, reason: "Not found" };
  const db = await getDb();
  const used = await db.collection("transactions").countDocuments({ "postings.accountId": id }, { limit: 1 });
  if (used > 0) {
    return { ok: false, reason: "This account has transactions. Archive it instead to keep your history." };
  }
  await (await col()).deleteOne({ _id: new ObjectId(id) });
  return { ok: true };
}

/** Sum of all postings per account (excluding opening balances). */
export async function postingTotals(): Promise<Record<string, number>> {
  const db = await getDb();
  const rows = await db
    .collection("transactions")
    .aggregate<{ _id: string; total: number }>([
      { $unwind: "$postings" },
      { $group: { _id: "$postings.accountId", total: { $sum: "$postings.amount" } } },
    ])
    .toArray();
  return Object.fromEntries(rows.map((r) => [r._id, r.total]));
}

export interface BalancesResult {
  accounts: AccountWithBalance[];
  /** Currencies we could not convert to the base currency (no rate known). */
  missingRates: string[];
}

export async function accountsWithBalances(
  settings: { baseCurrency: string; fxOverrides: Record<string, number> },
  opts: { includeArchived?: boolean } = {},
): Promise<BalancesResult> {
  const [accounts, totals] = await Promise.all([listAccounts(opts), postingTotals()]);
  const needsFx = accounts.some((a) => a.currency !== settings.baseCurrency);
  const table = needsFx
    ? await rateTable(settings.baseCurrency, settings.fxOverrides)
    : { base: settings.baseCurrency, usdRates: {}, overrides: {} };
  const missing = new Set<string>();
  const out = accounts.map((a) => {
    const balance = a.openingBalance + (totals[a.id] ?? 0);
    const rate = rateBetween(a.currency, settings.baseCurrency, table);
    if (rate === null) missing.add(a.currency);
    const balanceBase = rate === null ? 0 : convertMinor(balance, a.currency, settings.baseCurrency, rate);
    return { ...a, balance, balanceBase };
  });
  return { accounts: out, missingRates: [...missing] };
}
