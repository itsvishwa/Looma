import Link from "next/link";
import { FileUp, Search } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { listTransactions, type TxFilter } from "@/lib/server/transactions";
import { monthEnd, monthStart } from "@/lib/domain/dates";
import { Card, EmptyState, Input, LinkButton, PageHeader } from "@/components/ui";
import { Picker } from "@/components/picker";
import { TransactionList } from "@/components/transaction-list";

export const metadata = { title: "Activity" };

function str(v: string | string[] | undefined) {
  return typeof v === "string" && v ? v : undefined;
}

export default async function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  const sp = await searchParams;
  const ctx = await loadContext();
  const q = str(sp.q);
  const account = str(sp.account);
  const category = str(sp.category);
  const month = str(sp.month);
  const kind = str(sp.kind);
  const batch = str(sp.batch);
  const page = Math.max(1, Number(sp.page) || 1);

  const filter: TxFilter = { q, accountId: account, categoryId: category, importBatchId: batch };
  if (kind === "expense" || kind === "income" || kind === "transfer") filter.kind = kind;
  if (month && /^\d{4}-\d{2}$/.test(month)) {
    filter.from = monthStart(`${month}-01`);
    filter.to = monthEnd(`${month}-01`);
  }
  const { items, hasMore } = await listTransactions(filter, { limit: 60 * page });
  const filtered = Boolean(q || account || category || month || kind || batch);

  const nextParams = new URLSearchParams();
  for (const [k, v] of Object.entries({ q, account, category, month, kind, batch })) if (v) nextParams.set(k, v);
  nextParams.set("page", String(page + 1));

  return (
    <div className="fade-in">
      <PageHeader
        title="Activity"
        subtitle="Every rupee, dollar and cent, in one calm list."
        action={
          <LinkButton href="/import" variant="ghost" className="h-9 shrink-0 px-3 text-sm">
            <FileUp size={15} /> Import
          </LinkButton>
        }
      />
      {batch && (
        <p className="mb-4 rounded-2xl bg-surface-2 px-4 py-3 text-sm text-muted">Showing one import only.</p>
      )}

      <form className="mb-5 flex flex-col gap-2" role="search">
        {batch && <input type="hidden" name="batch" value={batch} />}
        <div className="relative">
          <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <Input name="q" defaultValue={q} placeholder="Search payee or note" className="pl-11" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Picker
            name="account"
            size="sm"
            aria-label="Account"
            defaultValue={account ?? ""}
            options={[{ value: "", label: "All accounts" }, ...ctx.allAccounts.map((a) => ({ value: a.id, label: a.name }))]}
          />
          <Picker
            name="category"
            size="sm"
            aria-label="Category"
            defaultValue={category ?? ""}
            searchPlaceholder="Search categories"
            options={[{ value: "", label: "All categories" }, ...ctx.categories.map((c) => ({ value: c.id, label: c.name, icon: c.icon }))]}
          />
          <Picker
            name="kind"
            size="sm"
            aria-label="Type"
            defaultValue={kind ?? ""}
            options={[
              { value: "", label: "All types" },
              { value: "expense", label: "Expenses" },
              { value: "income", label: "Income" },
              { value: "transfer", label: "Transfers" },
            ]}
          />
          <Input type="month" name="month" defaultValue={month} aria-label="Month" className="h-10 text-sm" />
        </div>
        <div className="flex gap-2">
          <button type="submit" className="h-9 rounded-full bg-surface-2 px-4 text-sm hover:bg-line">
            Apply
          </button>
          {filtered && (
            <Link href="/transactions" className="flex h-9 items-center rounded-full px-4 text-sm text-muted hover:text-ink">
              Clear
            </Link>
          )}
        </div>
      </form>

      {items.length === 0 ? (
        <EmptyState icon={filtered ? "🔍" : "🌱"} title={filtered ? "Nothing matches" : "No transactions yet"}>
          {filtered ? "Try a different search or clear the filters." : "Tap + to log your first one. It takes about five seconds."}
          {!filtered && (
            <div className="mt-4">
              <LinkButton href="/add">Add a transaction</LinkButton>
            </div>
          )}
        </EmptyState>
      ) : (
        <Card className="p-2">
          <TransactionList items={items} ctx={{ accounts: ctx.accountsById, categories: ctx.categoriesById, people: ctx.peopleById, today: ctx.today }} />
          {hasMore && (
            <div className="p-3 text-center">
              <Link href={`/transactions?${nextParams}`} scroll={false} className="text-sm text-accent hover:underline">
                Show more
              </Link>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
