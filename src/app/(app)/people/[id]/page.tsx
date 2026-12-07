import { notFound } from "next/navigation";

import { loadContext } from "@/lib/server/context";
import { getPerson } from "@/lib/server/people";
import { listTransactions, personBalances } from "@/lib/server/transactions";
import { formatMoney } from "@/lib/money";
import { Card, EmptyState, LinkButton, PageHeader, SectionTitle, cn, BackLink } from "@/components/ui";
import { Term } from "@/components/term";
import { TransactionList } from "@/components/transaction-list";
import { PersonSettings } from "./person-settings";

export const metadata = { title: "Person" };

export default async function PersonPage({ params }: PageProps<"/people/[id]">) {
  const { id } = await params;
  const [ctx, person, balances, history] = await Promise.all([loadContext(), getPerson(id), personBalances(), listTransactions({ personId: id }, { limit: 200 })]);
  if (!person) notFound();
  const base = ctx.settings.baseCurrency;
  const b = balances[id] ?? 0;
  return (
    <div className="fade-in flex flex-col gap-8">
      <div>
        <BackLink href="/people">People</BackLink>
        <PageHeader title={person.name} subtitle={person.note} />
      </div>
      <Card className="flex flex-col gap-4">
        <div>
          <p className="text-sm text-muted">
            <Term id="owes-you">{b > 0 ? `${person.name} owes you` : b < 0 ? `You owe ${person.name}` : "Between you"}</Term>
          </p>
          <p className={cn("mt-1 text-4xl font-semibold tracking-tight", b === 0 && "text-muted")}>{b === 0 ? "All square ✨" : formatMoney(Math.abs(b), base)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {b !== 0 && (
            <LinkButton href={`/people/add?person=${id}&settle=1`}>
              <Term id="settle-up">Settle up</Term>
            </LinkButton>
          )}
          <LinkButton href={`/people/add?person=${id}`} variant="soft">
            Record more
          </LinkButton>
        </div>
      </Card>

      <section>
        <SectionTitle>History</SectionTitle>
        {history.items.length === 0 ? (
          <EmptyState icon="🤝" title="Nothing recorded yet" />
        ) : (
          <Card className="p-2">
            <TransactionList items={history.items} ctx={{ accounts: ctx.accountsById, categories: ctx.categoriesById, today: ctx.today, people: ctx.peopleById }} />
          </Card>
        )}
      </section>

      <PersonSettings id={id} name={person.name} note={person.note} hasHistory={history.items.length > 0} />
    </div>
  );
}
