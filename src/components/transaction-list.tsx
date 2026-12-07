import Link from "next/link";
import { ArrowLeftRight, HandCoins, Scale } from "lucide-react";
import type { Account, Category, Transaction } from "@/lib/domain/types";
import { friendlyDate } from "@/lib/domain/dates";
import { ROLE_LABEL } from "@/lib/domain/people";
import { Money, cn } from "./ui";

export interface ListContext {
  accounts: Record<string, Account>;
  categories: Record<string, Category>;
  today: string;
  /** When viewing one account, amounts are shown from its point of view. */
  perspective?: string;
  /** Names of people, for lend / borrow entries. */
  people?: Record<string, string>;
}

function describe(tx: Transaction, ctx: ListContext) {
  const from = ctx.accounts[tx.accountId];
  const to = tx.toAccountId ? ctx.accounts[tx.toAccountId] : undefined;
  const cat = tx.categoryId ? ctx.categories[tx.categoryId] : undefined;
  switch (tx.kind) {
    case "transfer": {
      const toCard = to?.type === "credit_card";
      const title = toCard ? `Paid ${to?.name ?? "card"}` : `${from?.name ?? "?"} → ${to?.name ?? "?"}`;
      return { title: tx.payee || title, subtitle: tx.payee ? `${from?.name} → ${to?.name}` : "Transfer" + (tx.note ? ` · ${tx.note}` : ""), icon: null, color: "var(--surface-2)" };
    }
    case "adjustment":
      return { title: "Balance check", subtitle: from?.name ?? "", icon: null, color: "var(--surface-2)" };
    case "lend":
    case "borrow": {
      const who = (tx.personId && ctx.people?.[tx.personId]) || "someone";
      const title = tx.personRole ? ROLE_LABEL[tx.personRole].title(who) : tx.kind === "lend" ? `Lent to ${who}` : `From ${who}`;
      return { title, subtitle: [from?.name, tx.note].filter(Boolean).join(" · "), icon: null, color: "var(--surface-2)" };
    }
    default:
      return {
        title: tx.payee || cat?.name || (tx.kind === "income" ? "Income" : "Expense"),
        subtitle: [tx.payee ? cat?.name : undefined, from?.name, tx.note].filter(Boolean).join(" · "),
        icon: cat?.icon ?? (tx.kind === "income" ? "＋" : "•"),
        color: cat ? cat.color + "33" : "var(--surface-2)",
      };
  }
}

function signedAmount(tx: Transaction, ctx: ListContext): { minor: number; currency: string; tone: "positive" | "plain" | "negative" } {
  if (tx.kind === "income") return { minor: tx.amount, currency: tx.currency, tone: "positive" };
  if (tx.kind === "expense") return { minor: -tx.amount, currency: tx.currency, tone: "plain" };
  if (tx.kind === "adjustment") return { minor: tx.amount, currency: tx.currency, tone: "plain" };
  if (tx.kind === "lend") return { minor: -tx.amount, currency: tx.currency, tone: "plain" };
  if (tx.kind === "borrow") return { minor: tx.amount, currency: tx.currency, tone: "positive" };
  // transfer
  if (ctx.perspective && ctx.perspective === tx.toAccountId) {
    return { minor: tx.toAmount ?? tx.amount, currency: tx.toCurrency ?? tx.currency, tone: "positive" };
  }
  if (ctx.perspective) return { minor: -tx.amount, currency: tx.currency, tone: "plain" };
  return { minor: tx.amount, currency: tx.currency, tone: "plain" };
}

export function TransactionRow({ tx, ctx }: { tx: Transaction; ctx: ListContext }) {
  const d = describe(tx, ctx);
  const amt = signedAmount(tx, ctx);
  return (
    <Link
      href={`/transactions/${tx.id}`}
      className="flex items-center gap-3 rounded-2xl px-2 py-2.5 transition-colors hover:bg-surface-2"
    >
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-full text-lg"
        style={{ background: d.color }}
        aria-hidden
      >
        {tx.kind === "transfer" ? (
          <ArrowLeftRight size={17} className="text-muted" />
        ) : tx.kind === "adjustment" ? (
          <Scale size={17} className="text-muted" />
        ) : tx.kind === "lend" || tx.kind === "borrow" ? (
          <HandCoins size={17} className="text-muted" />
        ) : (
          d.icon
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{d.title}</span>
        {d.subtitle && <span className="block truncate text-sm text-muted">{d.subtitle}</span>}
      </span>
      <Money
        minor={amt.minor}
        currency={amt.currency}
        tone={amt.tone}
        signed={tx.kind !== "transfer" || Boolean(ctx.perspective)}
        className="font-medium"
      />
    </Link>
  );
}

export function TransactionList({ items, ctx, className }: { items: Transaction[]; ctx: ListContext; className?: string }) {
  const groups: Array<{ date: string; items: Transaction[] }> = [];
  for (const tx of items) {
    const last = groups[groups.length - 1];
    if (last && last.date === tx.date) last.items.push(tx);
    else groups.push({ date: tx.date, items: [tx] });
  }
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {groups.map((g) => (
        <section key={g.date}>
          <h3 className="mb-1 px-2 text-[13px] font-medium text-muted">{friendlyDate(g.date, ctx.today)}</h3>
          <div className="flex flex-col">
            {g.items.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} ctx={ctx} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
