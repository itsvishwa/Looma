import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Repeat } from "lucide-react";
import { deleteTransactionAction, updateTransactionAction } from "@/app/actions/transactions";
import { QuickAdd } from "@/components/quick-add";
import { quickAddData } from "@/lib/server/quick-add-data";
import { getTransaction } from "@/lib/server/transactions";
import { toDecimalString, formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/domain/dates";
import { Card, Button } from "@/components/ui";
import { Term } from "@/components/term";
import { DeleteTxButton } from "./delete-button";
import { ROLE_LABEL } from "@/lib/domain/people";

export const metadata = { title: "Transaction" };

export default async function TransactionPage({ params }: PageProps<"/transactions/[id]">) {
  const { id } = await params;
  const tx = await getTransaction(id);
  if (!tx) notFound();
  const { ctx, payees, accounts, rules } = await quickAddData();
  const remove = deleteTransactionAction.bind(null, id, "/transactions");

  // Archived accounts should still be selectable when editing an old transaction.
  const involved = [tx.accountId, tx.toAccountId].filter(Boolean) as string[];
  for (const accId of involved) {
    const a = ctx.accountsById[accId];
    if (a && !accounts.some((x) => x.id === accId)) {
      accounts.push({ id: a.id, name: `${a.name} (archived)`, type: a.type, currency: a.currency, color: a.color, balance: a.balance });
    }
  }

  if (tx.kind === "adjustment") {
    const acc = ctx.accountsById[tx.accountId];
    return (
      <div className="fade-in mx-auto max-w-lg">
        <Link href="/transactions" className="-ml-2 mb-4 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
          <ChevronLeft size={16} /> Activity
        </Link>
        <Card className="flex flex-col gap-3">
          <h1 className="text-lg font-semibold">
            <Term id="adjustment" />
          </h1>
          <p className="text-muted">
            {formatDate(tx.date, { day: "numeric", month: "long", year: "numeric" })} · {acc?.name}
          </p>
          <p className="text-3xl font-semibold">{formatMoney(tx.amount, tx.currency, { signed: true })}</p>
          <p className="text-sm text-muted">Added so Looma matched your bank balance. Delete it if it was a mistake.</p>
          <form action={remove}>
            <Button variant="danger" type="submit">Delete</Button>
          </form>
        </Card>
      </div>
    );
  }

  if (tx.kind === "lend" || tx.kind === "borrow") {
    const acc = ctx.accountsById[tx.accountId];
    const who = (tx.personId && ctx.peopleById[tx.personId]) || "someone";
    return (
      <div className="fade-in mx-auto max-w-lg">
        <Link href="/transactions" className="-ml-2 mb-4 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
          <ChevronLeft size={16} /> Activity
        </Link>
        <Card className="flex flex-col gap-3">
          <h1 className="text-lg font-semibold">{tx.personRole ? ROLE_LABEL[tx.personRole].title(who) : who}</h1>
          <p className="text-muted">
            {formatDate(tx.date, { day: "numeric", month: "long", year: "numeric" })} · {acc?.name}
            {tx.note ? ` · ${tx.note}` : ""}
          </p>
          <p className="text-3xl font-semibold">{formatMoney(tx.kind === "lend" ? -tx.amount : tx.amount, tx.currency, { signed: true })}</p>
          <p className="text-sm text-muted">
            <Term id="owes-you">Money between you and {who}</Term>. It isn&apos;t counted as spending or income.
          </p>
          <div className="flex flex-wrap gap-2">
            {tx.personId && (
              <Link href={`/people/${tx.personId}`} className="inline-flex h-11 items-center rounded-full bg-surface-2 px-5 text-sm hover:bg-line">
                See {who}
              </Link>
            )}
            <form action={remove}>
              <Button variant="danger" type="submit">Delete</Button>
            </form>
          </div>
        </Card>
      </div>
    );
  }

  const kind = tx.kind as "expense" | "income" | "transfer";
  return (
    <div className="mx-auto max-w-lg">
      <QuickAdd
        editing
        action={updateTransactionAction.bind(null, id)}
        accounts={accounts}
        categories={ctx.categories}
        payees={payees}
        rules={rules}
        lastByKind={{}}
        today={ctx.today}
        returnTo="/transactions"
        initial={{
          kind,
          amount: toDecimalString(tx.amount, tx.currency),
          accountId: tx.accountId,
          toAccountId: tx.toAccountId,
          toAmount: tx.toAmount !== undefined && tx.toCurrency && tx.toCurrency !== tx.currency ? toDecimalString(tx.toAmount, tx.toCurrency) : undefined,
          categoryId: tx.categoryId,
          payee: tx.payee,
          note: tx.note,
          date: tx.date,
        }}
        footer={
          <div className="flex flex-col items-center gap-2">
            {tx.recurringId ? (
              <Link href={`/plan/recurring/${tx.recurringId}`} className="flex items-center gap-1.5 text-sm text-muted hover:text-ink">
                <Repeat size={14} /> Added by a repeating item
              </Link>
            ) : (
              <Link href={`/plan/recurring/new?from=${id}`} className="flex items-center gap-1.5 text-sm text-muted hover:text-ink">
                <Repeat size={14} /> Repeat this every month…
              </Link>
            )}
            <DeleteTxButton action={remove} />
          </div>
        }
      />
    </div>
  );
}
