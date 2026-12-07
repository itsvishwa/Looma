import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { postingTotals } from "@/lib/server/accounts";
import { setArchivedAction, updateAccountAction } from "@/app/actions/accounts";
import { AccountForm } from "@/components/account-form";
import { Button, Card, PageHeader } from "@/components/ui";
import { DeleteAccountButton } from "./delete-button";
import { allCurrencies } from "@/lib/money";

export const metadata = { title: "Edit account" };

export default async function EditAccountPage({ params }: PageProps<"/accounts/[id]/edit">) {
  const { id } = await params;
  const ctx = await loadContext();
  const account = ctx.accountsById[id];
  if (!account) notFound();
  const totals = await postingTotals();
  const hasTx = totals[id] !== undefined;
  const update = updateAccountAction.bind(null, id);
  const archive = setArchivedAction.bind(null, id, !account.archived);

  return (
    <div className="fade-in mx-auto max-w-lg">
      <Link href={`/accounts/${id}`} className="-ml-2 mb-4 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
        <ChevronLeft size={16} /> {account.name}
      </Link>
      <PageHeader title="Edit account" />
      <AccountForm
        action={update}
        currencies={allCurrencies()}
        baseCurrency={ctx.settings.baseCurrency}
        today={ctx.today}
        initial={account}
        currencyLocked={hasTx}
        otherAccounts={ctx.accounts.filter((a) => a.id !== id).map((a) => ({ id: a.id, name: a.name, currency: a.currency, type: a.type }))}
      />
      <Card className="mt-8 flex flex-col gap-3">
        <p className="font-medium">{account.archived ? "Bring it back" : "Not using this account anymore?"}</p>
        <p className="text-sm text-muted">
          {account.archived
            ? "Unarchive it to show it in your lists and totals again."
            : "Archive it to hide it from lists and totals. Its history stays safe."}
        </p>
        <form action={archive}>
          <Button variant="soft" type="submit">
            {account.archived ? "Unarchive" : "Archive account"}
          </Button>
        </form>
        {!hasTx && <DeleteAccountButton id={id} />}
      </Card>
    </div>
  );
}
