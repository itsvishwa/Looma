import Link from "next/link";
import { Plus } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { ACCOUNT_GROUP_LABEL, type AccountType } from "@/lib/domain/types";
import { summarizeCard } from "@/lib/domain/card";
import { cardStatements } from "@/lib/server/cards";
import { formatDate, relativeDays } from "@/lib/domain/dates";
import { nextPaymentDate } from "@/lib/domain/loan";
import { fdStatus } from "@/lib/domain/fd";
import { listPeople } from "@/lib/server/people";
import { personBalances } from "@/lib/server/transactions";
import { formatMoney } from "@/lib/money";
import { Card, Dot, EmptyState, LinkButton, Money, Notice, PageHeader, SectionTitle } from "@/components/ui";
import { Term } from "@/components/term";

export const metadata = { title: "Accounts" };

const ORDER: AccountType[] = ["bank", "cash", "credit_card", "loan", "fixed_deposit"];

export default async function AccountsPage({ searchParams }: PageProps<"/accounts">) {
  const { added } = await searchParams;
  const { accounts, allAccounts, settings, today } = await loadContext();
  const dues = Object.fromEntries(
    await Promise.all(accounts.filter((a) => a.type === "credit_card").map(async (a) => [a.id, (await cardStatements(a, today, 0))?.cycle.current] as const)),
  );
  const [people, balances] = await Promise.all([listPeople(), personBalances()]);
  const owedToYou = Object.values(balances).filter((b) => b > 0).reduce((s, b) => s + b, 0);
  const youOwe = Object.values(balances).filter((b) => b < 0).reduce((s, b) => s - b, 0);
  const base = settings.baseCurrency;
  const archived = allAccounts.filter((a) => a.archived);
  const justAdded = typeof added === "string" ? accounts.find((a) => a.id === added) : undefined;

  return (
    <div className="fade-in">
      <PageHeader
        title="Accounts"
        subtitle="Everywhere your money lives."
        action={
          <LinkButton href="/accounts/new" variant="soft" className="h-10 px-4">
            <Plus size={17} /> New
          </LinkButton>
        }
      />

      {justAdded && (
        <div className="mb-6">
          <Notice>
            <p className="font-medium">“{justAdded.name}” is ready. 🌿</p>
            <p className="mt-0.5 text-muted">Add your other bank accounts, cards and cash too, so your totals are complete.</p>
            <div className="mt-3 flex gap-2">
              <LinkButton href="/accounts/new?welcome=1" className="h-9 px-4 text-sm">Add another</LinkButton>
              <LinkButton href="/" variant="ghost" className="h-9 px-4 text-sm">I&apos;m done for now</LinkButton>
            </div>
          </Notice>
        </div>
      )}

      {accounts.length === 0 ? (
        <EmptyState icon="🏦" title="No accounts yet">
          Start with the account you use most, then add cards and cash.
          <div className="mt-4">
            <LinkButton href="/accounts/new?welcome=1">Add your first account</LinkButton>
          </div>
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-8">
          {ORDER.map((type) => {
            const list = accounts.filter((a) => a.type === type);
            if (list.length === 0) return null;
            const total = list.reduce((s, a) => s + a.balanceBase, 0);
            return (
              <section key={type}>
                <SectionTitle
                  action={<Money minor={type === "credit_card" ? -Math.abs(total) : total} currency={base} className="text-sm text-muted" />}
                >
                  {ACCOUNT_GROUP_LABEL[type]}
                </SectionTitle>
                <Card className="flex flex-col p-2">
                  {list.map((a) => {
                    const card = a.card ? summarizeCard(a.balance, a.card, today) : null;
                    return (
                      <Link key={a.id} href={`/accounts/${a.id}`} className="flex items-center gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-surface-2">
                        <Dot color={a.color} className="size-3" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{a.name}</span>
                          <span className="block truncate text-sm text-muted">
                            {card
                              ? card.owed > 0
                                ? dues[a.id] && dues[a.id]!.remaining > 0
                                  ? `${dues[a.id]!.dueDate < today ? "Was due" : "Due"} ${relativeDays(dues[a.id]!.dueDate, today)} · ${card.utilization}% used`
                                  : `Statement paid · ${card.utilization}% used`
                                : "All paid off ✨"
                              : a.loan
                                ? a.balance < 0
                                  ? `Next payment ${relativeDays(nextPaymentDate(a.loan, today), today)} · ${paidOffLabel(a.balance, a.loan.principal)} paid off`
                                  : "Paid off ✨"
                                : a.fd
                                  ? fdStatus(a.fd, today).matured
                                    ? "Matured: tap to close or renew"
                                    : `Matures ${formatDate(a.fd.maturityDate, { day: "numeric", month: "short", year: "numeric" })} · ${a.fd.annualRate}%`
                                  : a.institution ?? (a.currency !== base ? a.currency : " ")}
                          </span>
                        </span>
                        <span className="text-right">
                          <Money minor={a.type === "credit_card" ? -(card?.owed ?? 0) : a.type === "loan" ? Math.min(0, a.balance) : a.balance} currency={a.currency} className="block font-medium" />
                          {a.currency !== base && (
                            <Money minor={a.balanceBase} currency={base} className="block text-xs text-muted" tone="plain" />
                          )}
                        </span>
                      </Link>
                    );
                  })}
                </Card>
                {type === "credit_card" && (
                  <p className="mt-2 px-2 text-xs text-muted">
                    Card amounts show what you <Term id="card-debt">owe</Term>.
                  </p>
                )}
                {type === "fixed_deposit" && (
                  <p className="mt-2 px-2 text-xs text-muted">
                    Deposits show the amount you put in. Interest is added when they mature.
                  </p>
                )}
              </section>
            );
          })}

          <section>
            <SectionTitle
              action={
                <Link href="/people" className="text-sm text-muted hover:text-ink">
                  {people.length ? "Open" : "Start"}
                </Link>
              }
            >
              <Term id="owes-you">People</Term>
            </SectionTitle>
            <Link href="/people" className="flex items-center gap-3 rounded-xl2 bg-surface px-5 py-4 shadow-soft transition-colors hover:bg-surface-2">
              <span className="text-xl" aria-hidden>
                🤝
              </span>
              <span className="min-w-0 flex-1 text-sm">
                {people.length === 0 ? (
                  <span className="text-muted">Keep track of money you lend to and borrow from friends and family.</span>
                ) : owedToYou === 0 && youOwe === 0 ? (
                  <span className="text-muted">You&apos;re all square with everyone. ✨</span>
                ) : (
                  <span>
                    {owedToYou > 0 && (
                      <>
                        Owed to you <strong className="text-positive">{formatMoney(owedToYou, base)}</strong>
                      </>
                    )}
                    {owedToYou > 0 && youOwe > 0 && <span className="text-muted"> · </span>}
                    {youOwe > 0 && (
                      <>
                        You owe <strong>{formatMoney(youOwe, base)}</strong>
                      </>
                    )}
                  </span>
                )}
              </span>
            </Link>
          </section>

          {archived.length > 0 && (
            <section>
              <SectionTitle>Archived</SectionTitle>
              <Card className="flex flex-col p-2 opacity-70">
                {archived.map((a) => (
                  <Link key={a.id} href={`/accounts/${a.id}`} className="flex items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-surface-2">
                    <Dot color={a.color} />
                    <span className="flex-1 truncate">{a.name}</span>
                    <Money minor={a.balance} currency={a.currency} className="text-sm text-muted" tone="plain" />
                  </Link>
                ))}
              </Card>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/** "37%", or "<1%" for a loan that has only just started being paid down. */
function paidOffLabel(balance: number, principal: number) {
  const share = Math.max(0, (1 + balance / principal) * 100);
  return share > 0 && share < 1 ? "<1%" : `${Math.round(share)}%`;
}
