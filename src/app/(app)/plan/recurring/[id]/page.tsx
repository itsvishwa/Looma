import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { getRecurring } from "@/lib/server/recurring";
import { listTransactions } from "@/lib/server/transactions";
import { updateRecurringAction } from "@/app/actions/recurring";
import { toDecimalString } from "@/lib/money";
import { Card, Notice, PageHeader, SectionTitle } from "@/components/ui";
import { RecurringForm } from "@/components/recurring-form";
import { TransactionList } from "@/components/transaction-list";
import { RecurringControls } from "./controls";

export const metadata = { title: "Repeating item" };

export default async function EditRecurringPage({ params }: PageProps<"/plan/recurring/[id]">) {
  const { id } = await params;
  const ctx = await loadContext();
  const item = await getRecurring(id);
  if (!item) notFound();
  const account = ctx.accountsById[item.accountId];
  const toAccount = item.toAccountId ? ctx.accountsById[item.toAccountId] : undefined;
  const { items: posted } = await listTransactions({ recurringId: id }, { limit: 6 });

  const accounts = ctx.accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency, type: a.type }));
  for (const a of [account, toAccount]) {
    if (a && !accounts.some((x) => x.id === a.id)) accounts.push({ id: a.id, name: `${a.name} (archived)`, currency: a.currency, type: a.type });
  }

  return (
    <div className="fade-in mx-auto max-w-lg">
      <Link href="/plan#recurring" className="-ml-2 mb-4 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
        <ChevronLeft size={16} /> Plan
      </Link>
      <PageHeader title="Repeating item" subtitle="Changes apply from now on. Anything already added stays as it is." />
      {item.problem && (
        <div className="mb-5">
          <Notice tone="warn">
            Paused because: {item.problem} Fix the details below, then resume.
          </Notice>
        </div>
      )}
      <RecurringForm
        editing
        action={updateRecurringAction.bind(null, id)}
        accounts={accounts}
        categories={ctx.categories}
        today={ctx.today}
        initial={{
          kind: item.kind,
          amount: toDecimalString(item.amount, account?.currency ?? ctx.settings.baseCurrency),
          accountId: item.accountId,
          toAccountId: item.toAccountId,
          toAmount: item.toAmount !== undefined && toAccount ? toDecimalString(item.toAmount, toAccount.currency) : undefined,
          categoryId: item.categoryId,
          payee: item.payee,
          note: item.note,
          freq: item.schedule.freq,
          interval: item.schedule.interval,
          startDate: item.schedule.startDate,
          ends: item.schedule.endAfter !== undefined ? "count" : item.schedule.endDate ? "date" : "never",
          endAfter: item.schedule.endAfter !== undefined ? String(item.schedule.endAfter) : undefined,
          endDate: item.schedule.endDate,
          mode: item.mode,
        }}
      />
      <div className="mt-4">
        <RecurringControls id={id} paused={item.paused} />
      </div>
      {posted.length > 0 && (
        <section className="mt-8">
          <SectionTitle>Added so far</SectionTitle>
          <Card className="p-2">
            <TransactionList items={posted} ctx={{ accounts: ctx.accountsById, categories: ctx.categoriesById, people: ctx.peopleById, today: ctx.today }} />
          </Card>
        </section>
      )}
    </div>
  );
}
