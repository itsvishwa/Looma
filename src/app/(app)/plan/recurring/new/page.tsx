import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { getTransaction } from "@/lib/server/transactions";
import { createRecurringAction } from "@/app/actions/recurring";
import { addMonths } from "@/lib/domain/dates";
import { toDecimalString } from "@/lib/money";
import { PageHeader } from "@/components/ui";
import { RecurringForm, type RFInitial } from "@/components/recurring-form";

export const metadata = { title: "New repeating item" };

export default async function NewRecurringPage({ searchParams }: PageProps<"/plan/recurring/new">) {
  const ctx = await loadContext();
  const { from } = await searchParams;
  const tx = typeof from === "string" ? await getTransaction(from) : null;
  const first = ctx.accounts.find((a) => a.type !== "credit_card") ?? ctx.accounts[0];

  // "Repeat this" from a transaction: same details, starting a month after it.
  const initial: RFInitial =
    tx && (tx.kind === "expense" || tx.kind === "income" || tx.kind === "transfer")
      ? {
          kind: tx.kind,
          amount: toDecimalString(tx.amount, tx.currency),
          accountId: tx.accountId,
          toAccountId: tx.toAccountId,
          categoryId: tx.categoryId,
          payee: tx.payee,
          note: tx.note,
          freq: "monthly",
          interval: 1,
          startDate: addMonths(tx.date, 1),
          ends: "never",
          mode: "auto",
        }
      : { kind: "expense", amount: "", accountId: first?.id ?? "", freq: "monthly", interval: 1, startDate: ctx.today, ends: "never", mode: "auto" };

  return (
    <div className="fade-in mx-auto max-w-lg">
      <Link href="/plan#recurring" className="-ml-2 mb-4 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
        <ChevronLeft size={16} /> Plan
      </Link>
      <PageHeader title="Something that repeats" subtitle="Salary, rent, subscriptions, bills. Add it once." />
      {ctx.accounts.length === 0 ? (
        <p className="text-muted">Add an account first.</p>
      ) : (
        <RecurringForm
          action={createRecurringAction}
          accounts={ctx.accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency, type: a.type }))}
          categories={ctx.categories}
          today={ctx.today}
          initial={initial}
        />
      )}
    </div>
  );
}
