import { createAccountAction } from "@/app/actions/accounts";
import { AccountForm } from "@/components/account-form";
import { PageHeader } from "@/components/ui";
import { loadContext } from "@/lib/server/context";
import { allCurrencies } from "@/lib/money";
import { ACCOUNT_TYPES } from "@/lib/domain/types";

export const metadata = { title: "New account" };

export default async function NewAccountPage({ searchParams }: PageProps<"/accounts/new">) {
  const { welcome, type } = await searchParams;
  const { settings, today, accounts } = await loadContext();
  const first = accounts.length === 0;
  return (
    <div className="fade-in mx-auto max-w-lg">
      <PageHeader
        title={first ? "Your first account" : "New account"}
        subtitle={first ? "Start with the account you use most. You can add the rest after." : "A bank account, card, cash, loan or fixed deposit."}
      />
      <AccountForm
        action={createAccountAction}
        currencies={allCurrencies()}
        baseCurrency={settings.baseCurrency}
        today={today}
        welcome={Boolean(welcome)}
        otherAccounts={accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency, type: a.type }))}
        initialType={ACCOUNT_TYPES.find((t) => t === type)}
      />
    </div>
  );
}
