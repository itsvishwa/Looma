import Link from "next/link";
import { Plus } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { listPeople } from "@/lib/server/people";
import { personBalances } from "@/lib/server/transactions";
import { formatMoney } from "@/lib/money";
import { Card, EmptyState, LinkButton, PageHeader, cn } from "@/components/ui";
import { Term } from "@/components/term";

export const metadata = { title: "People" };

export default async function PeoplePage() {
  const ctx = await loadContext();
  const base = ctx.settings.baseCurrency;
  const [people, balances] = await Promise.all([listPeople(), personBalances()]);
  const rows = people.map((p) => ({ p, b: balances[p.id] ?? 0 })).sort((a, b) => Math.abs(b.b) - Math.abs(a.b) || a.p.name.localeCompare(b.p.name));
  const owedToYou = rows.filter((r) => r.b > 0).reduce((s, r) => s + r.b, 0);
  const youOwe = rows.filter((r) => r.b < 0).reduce((s, r) => s - r.b, 0);

  return (
    <div className="fade-in flex flex-col gap-8">
      <PageHeader
        title="People"
        subtitle="Money between you and friends or family."
        action={
          <LinkButton href="/people/add" variant="soft" className="h-10 px-4">
            <Plus size={17} /> Record
          </LinkButton>
        }
      />
      {people.length === 0 ? (
        <EmptyState icon="🤝" title="No one here yet">
          Lent a friend some cash, or paid for someone&apos;s ticket? Note it here so nobody forgets. It doesn&apos;t count as spending.
          <div className="mt-4">
            <LinkButton href="/people/add">Record the first one</LinkButton>
          </div>
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Card className="p-4">
              <p className="text-sm text-muted">
                <Term id="owes-you">Owed to you</Term>
              </p>
              <p className="mt-1 whitespace-nowrap text-lg font-semibold tracking-tight tabular-nums sm:text-xl">{formatMoney(owedToYou, base, { compact: owedToYou >= 100_000_000 })}</p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-muted">You owe</p>
              <p className="mt-1 whitespace-nowrap text-lg font-semibold tracking-tight tabular-nums sm:text-xl">{formatMoney(youOwe, base, { compact: youOwe >= 100_000_000 })}</p>
            </Card>
          </div>
          <Card className="flex flex-col p-2">
            {rows.map(({ p, b }) => (
              <Link key={p.id} href={`/people/${p.id}`} className="flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-surface-2">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 font-medium">{p.name.slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block truncate text-sm text-muted">{b > 0 ? "Owes you" : b < 0 ? "You owe them" : "All square"}</span>
                </span>
                <span className={cn("shrink-0 font-medium tabular-nums", b > 0 && "text-positive", b === 0 && "text-muted")}>
                  {b === 0 ? "—" : formatMoney(Math.abs(b), base)}
                </span>
              </Link>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}
