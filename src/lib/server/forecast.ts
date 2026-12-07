import "server-only";
import { rateTable } from "./fx";
import { listRecurring } from "./recurring";
import { cardStatements } from "./cards";
import { usualPaymentSource } from "./transactions";
import { loanOutstandingOn } from "./loans";
import { forecast, type ForecastAccount, type ForecastEvent } from "@/lib/domain/forecast";
import { datesUntil } from "@/lib/domain/recurring";
import { dueDateFor } from "@/lib/domain/statement";
import { amortization, nextPaymentDate } from "@/lib/domain/loan";
import { maturityValue } from "@/lib/domain/fd";
import { addDays } from "@/lib/domain/dates";
import { rateBetween } from "@/lib/domain/fx";
import { minorRatio } from "@/lib/money";
import type { AccountWithBalance } from "@/lib/domain/types";

interface Ctx {
  today: string;
  accounts: AccountWithBalance[];
  accountsById: Record<string, AccountWithBalance>;
  settings: { baseCurrency: string; fxOverrides: Record<string, number> };
}

/**
 * Where your cash is heading: bank and cash balances projected from repeating items,
 * card bills, loan payments and deposits maturing.
 */
export async function buildForecast(ctx: Ctx, days: number) {
  const { today } = ctx;
  const base = ctx.settings.baseCurrency;
  const until = addDays(today, days);
  const table = await rateTable(base, ctx.settings.fxOverrides);
  const ratio = (cur: string) => {
    const r = rateBetween(cur, base, table);
    return r === null ? null : minorRatio(cur, base, r);
  };

  const cash: ForecastAccount[] = [];
  for (const a of ctx.accounts) {
    if (a.type !== "bank" && a.type !== "cash") continue;
    const r = ratio(a.currency);
    if (r !== null) cash.push({ id: a.id, name: a.name, currency: a.currency, balance: a.balance, rateToBase: r });
  }
  const firstBank = (currency: string) => ctx.accounts.find((a) => a.type === "bank" && a.currency === currency)?.id;
  const events: ForecastEvent[] = [];

  // Repeating items (anything waiting for an OK counts as happening today).
  const repeating = (await listRecurring()).filter((i) => !i.paused && i.nextDate);
  const coveredByRepeat = new Set<string>();
  for (const item of repeating) {
    if (item.kind === "transfer" && item.toAccountId) coveredByRepeat.add(item.toAccountId);
    const name = item.payee || (item.kind === "transfer" ? `To ${ctx.accountsById[item.toAccountId ?? ""]?.name ?? "account"}` : item.kind === "income" ? "Income" : "Expense");
    for (const d of datesUntil(item.schedule, item.count, until, 400)) {
      const date = d < today ? today : d;
      if (item.kind === "income") events.push({ date, accountId: item.accountId, amount: item.amount, label: name, kind: "recurring" });
      else events.push({ date, accountId: item.accountId, amount: -item.amount, label: name, kind: "recurring" });
      if (item.kind === "transfer" && item.toAccountId) {
        events.push({ date, accountId: item.toAccountId, amount: item.toAmount ?? item.amount, label: name, kind: "recurring" });
      }
    }
  }

  for (const a of ctx.accounts) {
    // Card bills, unless a repeating payment already covers them.
    if (a.type === "credit_card" && a.card && !coveredByRepeat.has(a.id)) {
      const s = await cardStatements(a, today, 0);
      const from = (await usualPaymentSource(a.id)) ?? firstBank(a.currency);
      if (!s || !from) continue;
      const { current, unbilled, nextStatementDate } = s.cycle;
      if (current.remaining > 0) {
        events.push({ date: current.dueDate < today ? today : current.dueDate, accountId: from, amount: -current.remaining, label: `${a.name} bill`, kind: "card" });
      }
      const nextDue = dueDateFor(nextStatementDate, a.card.dueDay);
      if (unbilled > 0 && nextDue <= until) {
        events.push({ date: nextDue, accountId: from, amount: -unbilled, label: `${a.name} next bill (so far)`, kind: "card" });
      }
    }
    // Loan payments, unless a repeating payment already covers them.
    if (a.type === "loan" && a.loan && !coveredByRepeat.has(a.id)) {
      const from = a.loan.payFromAccountId ?? (await usualPaymentSource(a.id));
      if (!from) continue;
      const outstanding = await loanOutstandingOn(a.id, today);
      const rows = amortization(outstanding, a.loan, a.loan.emi, nextPaymentDate(a.loan, today));
      for (const r of rows) {
        if (r.date > until) break;
        events.push({ date: r.date, accountId: from, amount: -r.payment, label: `${a.name} payment`, kind: "loan" });
      }
    }
    // Deposits maturing into an account.
    if (a.type === "fixed_deposit" && a.fd?.payoutAccountId && a.fd.maturityDate >= today && a.fd.maturityDate <= until) {
      const to = ctx.accountsById[a.fd.payoutAccountId];
      const rFrom = ratio(a.currency);
      const rTo = to ? ratio(to.currency) : null;
      if (to && rFrom !== null && rTo !== null) {
        const value = a.balance + (maturityValue(a.fd) - a.fd.principal);
        events.push({ date: a.fd.maturityDate, accountId: to.id, amount: Math.round((value * rFrom) / rTo), label: `${a.name} matures`, kind: "fd" });
      }
    }
  }

  return forecast(cash, events, today, days);
}
