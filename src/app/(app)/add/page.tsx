import { createTransactionAction } from "@/app/actions/transactions";
import { QuickAdd, type QAInitial } from "@/components/quick-add";
import { quickAddData } from "@/lib/server/quick-add-data";
import { lastAccountByKind } from "@/lib/server/transactions";
import { defaultAccountFor } from "@/lib/domain/defaults";

export const metadata = { title: "Add" };

function str(v: string | string[] | undefined) {
  return typeof v === "string" ? v : undefined;
}

export default async function AddPage({ searchParams }: PageProps<"/add">) {
  const sp = await searchParams;
  const { ctx, payees, accounts, rules } = await quickAddData();
  const lastByKind = await lastAccountByKind();
  const ids = new Set(accounts.map((a) => a.id));

  const kindParam = str(sp.kind);
  const kind: QAInitial["kind"] = kindParam === "income" || kindParam === "transfer" ? kindParam : "expense";
  const to = str(sp.to);
  let accountId = str(sp.account);
  if (!accountId || !ids.has(accountId)) accountId = defaultAccountFor(kind, accounts, lastByKind, to);
  const returnTo = str(sp.returnTo) ?? "/";

  return (
    <div className="mx-auto max-w-lg">
      <QuickAdd
        action={createTransactionAction}
        accounts={accounts}
        categories={ctx.categories}
        payees={payees}
        rules={rules}
        lastByKind={lastByKind}
        today={ctx.today}
        returnTo={returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/"}
        initial={{
          kind,
          amount: "",
          accountId,
          toAccountId: to && ids.has(to) ? to : undefined,
          date: ctx.today,
        }}
      />
    </div>
  );
}
