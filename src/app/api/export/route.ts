import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "@/lib/auth-token";
import { getOwnerDoc, publicSettings } from "@/lib/server/settings";
import { listAccounts } from "@/lib/server/accounts";
import { listCategories } from "@/lib/server/categories";
import { exportAllTransactions } from "@/lib/server/transactions";
import { exportAutomation } from "@/lib/server/imports";
import { listPeople } from "@/lib/server/people";
import { toDecimalString } from "@/lib/money";

function csvCell(v: unknown): string {
  const s = v === undefined || v === null ? "" : String(v);
  // Neutralise spreadsheet formula injection and quote when needed.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export async function GET(request: NextRequest) {
  const owner = await getOwnerDoc();
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!owner || !session || session.sv !== owner.sessionVersion) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  const [accounts, categories, transactions, automation] = await Promise.all([
    listAccounts({ includeArchived: true }),
    listCategories({ includeArchived: true }),
    exportAllTransactions(),
    exportAutomation(),
  ]);
  const stamp = new Date().toISOString().slice(0, 10);

  if (request.nextUrl.searchParams.get("format") === "csv") {
    const acc = Object.fromEntries(accounts.map((a) => [a.id, a.name]));
    const cat = Object.fromEntries(categories.map((c) => [c.id, c.name]));
    const person = Object.fromEntries((await listPeople({ includeArchived: true })).map((p) => [p.id, p.name]));
    const header = ["date", "type", "account", "amount", "currency", "to_account", "to_amount", "to_currency", "category", "payee", "note", "amount_in_base", "base_currency", "person"];
    const rows = transactions.map((t) =>
      [
        t.date,
        t.kind,
        acc[t.accountId],
        toDecimalString(t.kind === "expense" || t.kind === "lend" ? -t.amount : t.amount, t.currency),
        t.currency,
        t.toAccountId ? acc[t.toAccountId] : "",
        t.toAmount !== undefined && t.toCurrency ? toDecimalString(t.toAmount, t.toCurrency) : "",
        t.toCurrency ?? "",
        t.categoryId ? cat[t.categoryId] : "",
        t.payee,
        t.note,
        toDecimalString(t.kind === "expense" || t.kind === "lend" ? -t.baseAmount : t.baseAmount, t.baseCurrency),
        t.baseCurrency,
        t.personId ? person[t.personId] : "",
      ]
        .map(csvCell)
        .join(","),
    );
    return new NextResponse([header.join(","), ...rows].join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="looma-transactions-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const backup = {
    app: "looma",
    format: 3,
    exportedAt: new Date().toISOString(),
    settings: publicSettings(owner),
    note: "Amounts are integer minor units (e.g. cents) of the given currency.",
    accounts,
    categories,
    transactions,
    ...automation,
  };
  return new NextResponse(JSON.stringify(backup, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="looma-backup-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
