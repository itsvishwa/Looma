import Link from "next/link";
import { ChevronRight, Download, Upload } from "lucide-react";
import { cookies } from "next/headers";
import { loadContext } from "@/lib/server/context";
import { fxLastUpdated, rateTable } from "@/lib/server/fx";
import { rateBetween } from "@/lib/domain/fx";
import { currencyName } from "@/lib/money";
import { logoutAction, logoutEverywhereAction, setThemeAction } from "@/app/actions/auth";
import { Button, Card, PageHeader, SectionTitle, cn } from "@/components/ui";
import { Term } from "@/components/term";
import { FxRow } from "./fx-row";
import { PasswordForm } from "./password-form";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await loadContext();
  const { settings } = ctx;
  const theme = (await cookies()).get("looma_theme")?.value ?? "system";
  const foreign = [...new Set(ctx.allAccounts.map((a) => a.currency).filter((c) => c !== settings.baseCurrency))].sort();
  const table = foreign.length ? await rateTable(settings.baseCurrency, {}) : null;
  const updated = foreign.length ? await fxLastUpdated() : null;

  return (
    <div className="fade-in flex flex-col gap-8">
      <PageHeader title="Settings" />

      <section>
        <SectionTitle>Appearance</SectionTitle>
        <Card>
          <form action={setThemeAction} className="flex gap-2">
            {(["system", "light", "dark"] as const).map((t) => (
              <button
                key={t}
                name="theme"
                value={t}
                className={cn(
                  "flex-1 rounded-2xl border px-3 py-3 text-sm capitalize transition-colors",
                  theme === t ? "border-accent bg-accent-soft font-medium" : "border-line hover:bg-surface-2",
                )}
              >
                {t === "system" ? "Match device" : t}
              </button>
            ))}
          </form>
        </Card>
      </section>

      <section>
        <SectionTitle>Money</SectionTitle>
        <Card className="flex flex-col divide-y divide-line p-2">
          <div className="flex items-center justify-between px-3 py-3">
            <Term id="base-currency" />
            <span className="text-muted">
              {settings.baseCurrency} · {currencyName(settings.baseCurrency)}
            </span>
          </div>
          <Link href="/settings/categories" className="flex items-center justify-between rounded-2xl px-3 py-3 hover:bg-surface-2">
            <span>Categories</span>
            <span className="flex items-center gap-1 text-muted">
              {ctx.categories.length} <ChevronRight size={16} />
            </span>
          </Link>
          <Link href="/settings/rules" className="flex items-center justify-between rounded-2xl px-3 py-3 hover:bg-surface-2">
            <span>
              Rules
              <span className="block text-sm text-muted">Fill in categories and tidy names automatically</span>
            </span>
            <ChevronRight size={16} className="text-muted" />
          </Link>
          <Link href="/plan" className="flex items-center justify-between rounded-2xl px-3 py-3 hover:bg-surface-2">
            <span>Budgets and repeating items</span>
            <ChevronRight size={16} className="text-muted" />
          </Link>
          <Link href="/glossary" className="flex items-center justify-between rounded-2xl px-3 py-3 hover:bg-surface-2">
            <span>Money words explained</span>
            <ChevronRight size={16} className="text-muted" />
          </Link>
        </Card>
      </section>

      <section id="fx">
        <SectionTitle>
          <Term id="exchange-rate">Exchange rates</Term>
        </SectionTitle>
        <Card className="flex flex-col gap-3">
          {foreign.length === 0 ? (
            <p className="text-sm text-muted">All your accounts use {settings.baseCurrency}, so no rates are needed.</p>
          ) : (
            <>
              <p className="text-sm text-muted">
                Rates update automatically once a day{updated ? ` (last: ${updated.toISOString().slice(0, 16).replace("T", " ")} UTC)` : ""}. Set
                your own rate if you prefer the one your bank uses.
              </p>
              {foreign.map((code) => (
                <FxRow
                  key={code}
                  code={code}
                  base={settings.baseCurrency}
                  autoRate={table ? rateBetween(code, settings.baseCurrency, table) : null}
                  override={settings.fxOverrides[code]}
                />
              ))}
            </>
          )}
        </Card>
      </section>

      <section>
        <SectionTitle>Your data</SectionTitle>
        <Card className="flex flex-col gap-3">
          <p className="text-sm text-muted">
            Your data lives in your own database. Download a full copy any time: no lock-in, ever.
          </p>
          <div className="flex flex-wrap gap-2">
            <a href="/api/export?format=json" className="inline-flex h-10 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm hover:bg-line">
              <Download size={16} /> Full backup (JSON)
            </a>
            <a href="/api/export?format=csv" className="inline-flex h-10 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm hover:bg-line">
              <Download size={16} /> Transactions (CSV)
            </a>
            <Link href="/import" className="inline-flex h-10 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm hover:bg-line">
              <Upload size={16} /> Import a bank statement
            </Link>
          </div>
        </Card>
      </section>

      <section>
        <SectionTitle>Security</SectionTitle>
        <Card className="flex flex-col gap-6">
          <PasswordForm />
          <div className="flex flex-wrap gap-2 border-t border-line pt-5">
            <form action={logoutEverywhereAction}>
              <Button variant="soft" type="submit">
                Sign out other devices
              </Button>
            </form>
            <form action={logoutAction}>
              <Button variant="ghost" type="submit">
                Sign out
              </Button>
            </form>
          </div>
        </Card>
      </section>

      <p className="pb-4 text-center text-xs text-muted">
        Looma · open source · your data, your database
      </p>
    </div>
  );
}
