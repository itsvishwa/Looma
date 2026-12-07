import { createAccountAction } from "@/app/actions/accounts";
import { AccountForm } from "@/components/account-form";
import { PageHeader } from "@/components/ui";
import { loadContext } from "@/lib/server/context";
import { allCurrencies } from "@/lib/money";

export const metadata = { title: "New account" };

export default async function NewAccountPage({ searchParams }: PageProps<"/accounts/new">) {
  const { welcome } = await searchParams;
  const { settings, today, accounts } = await loadContext();
  const first = accounts.length === 0;
  return (
    <div className="fade-in mx-auto max-w-lg">
      <PageHeader
        title={first ? "Your first account" : "New account"}
        subtitle={first ? "Start with the account you use most. You can add the rest after." : "A bank account, a card, or cash."}
      />
      <AccountForm
        action={createAccountAction}
        currencies={allCurrencies()}
        baseCurrency={settings.baseCurrency}
        today={today}
        welcome={Boolean(welcome)}
      />
    </div>
  );
}
