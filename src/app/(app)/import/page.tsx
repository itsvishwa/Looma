import { loadContext } from "@/lib/server/context";
import { listTemplates, recentBatches } from "@/lib/server/imports";
import { PageHeader, SectionTitle, Card } from "@/components/ui";
import { ImportWizard } from "@/components/import-wizard";
import { friendlyDate, todayIn } from "@/lib/domain/dates";
import { RecentImports, TemplateList } from "./recent";

export const metadata = { title: "Import" };

export default async function ImportPage({ searchParams }: PageProps<"/import">) {
  const sp = await searchParams;
  const ctx = await loadContext();
  const [templates, batches] = await Promise.all([listTemplates(), recentBatches()]);
  const accounts = ctx.accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency, type: a.type }));
  const defaultAccountId = typeof sp.account === "string" && accounts.some((a) => a.id === sp.account) ? sp.account : undefined;

  return (
    <div className="fade-in flex flex-col gap-8">
      <PageHeader title="Import a statement" subtitle="Bring in transactions from your bank's CSV or Excel export." />
      <ImportWizard accounts={accounts} categories={ctx.categories} templates={templates} defaultAccountId={defaultAccountId} />

      {batches.length > 0 && (
        <section>
          <SectionTitle>Recent imports</SectionTitle>
          <Card className="p-2">
            <RecentImports
              items={batches.map((b) => ({
                ...b,
                when: friendlyDate(todayIn(ctx.settings.timeZone, new Date(b.createdAt)), ctx.today),
                accountName: ctx.accountsById[b.accountId]?.name ?? "Deleted account",
              }))}
            />
          </Card>
        </section>
      )}

      {templates.length > 0 && (
        <section>
          <SectionTitle>Saved templates</SectionTitle>
          <Card className="p-2">
            <TemplateList items={templates.map((t) => ({ id: t.id, name: t.name }))} />
          </Card>
        </section>
      )}
    </div>
  );
}
