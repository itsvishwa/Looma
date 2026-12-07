import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { getPerson, listPeople } from "@/lib/server/people";
import { personBalances } from "@/lib/server/transactions";
import { createPersonEntryAction } from "@/app/actions/people";
import { PersonEntryForm } from "@/components/person-entry-form";
import { PageHeader } from "@/components/ui";
import { toDecimalString } from "@/lib/money";

export const metadata = { title: "Record money with someone" };

export default async function AddPersonEntryPage({ searchParams }: PageProps<"/people/add">) {
  const sp = await searchParams;
  const ctx = await loadContext();
  const base = ctx.settings.baseCurrency;
  const [people, person, balances] = await Promise.all([
    listPeople(),
    typeof sp.person === "string" ? getPerson(sp.person) : Promise.resolve(null),
    personBalances(),
  ]);
  const accounts = ctx.accounts.filter((a) => a.type !== "loan" && a.type !== "fixed_deposit");
  const baseAccount = accounts.find((a) => a.currency === base && a.type !== "credit_card");
  // "Settle up": prefill whatever is left between you.
  const balance = person ? (balances[person.id] ?? 0) : 0;
  const settle = sp.settle === "1" && person && balance !== 0;
  return (
    <div className="fade-in mx-auto max-w-lg">
      <Link href={person ? `/people/${person.id}` : "/people"} className="-ml-2 mb-4 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
        <ChevronLeft size={16} /> {person ? person.name : "People"}
      </Link>
      <PageHeader title={settle ? `Settle up with ${person!.name}` : "Money with someone"} />
      <PersonEntryForm
        action={createPersonEntryAction}
        people={people.map((p) => p.name)}
        accounts={accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency }))}
        today={ctx.today}
        initial={{
          name: person?.name,
          role: settle ? (balance > 0 ? "got-back" : "repaid-them") : undefined,
          amount: settle ? toDecimalString(Math.abs(balance), base) : undefined,
          accountId: settle ? baseAccount?.id : undefined,
        }}
      />
    </div>
  );
}
