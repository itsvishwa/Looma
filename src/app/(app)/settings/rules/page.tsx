import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { listRules } from "@/lib/server/rules";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { ApplyToPast, RuleForm, RuleRow } from "./rule-forms";

export const metadata = { title: "Rules" };

export default async function RulesPage() {
  const ctx = await loadContext();
  const rules = await listRules();
  const base = ctx.settings.baseCurrency;
  return (
    <div className="fade-in mx-auto max-w-2xl">
      <Link href="/settings" className="-ml-2 mb-4 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
        <ChevronLeft size={16} /> Settings
      </Link>
      <PageHeader
        title="Rules"
        subtitle="Teach Looma once: “anything from KEELLS is Groceries”. Rules sort imported statements and suggest categories as you type."
      />
      <div className="flex flex-col gap-8">
        <section>
          <SectionTitle>{rules.length ? "Your rules, checked top to bottom" : "Your first rule"}</SectionTitle>
          <Card className="flex flex-col gap-1 p-2">
            {rules.map((r, i) => (
              <RuleRow key={r.id} rule={r} categories={ctx.categories} baseCurrency={base} first={i === 0} last={i === rules.length - 1} />
            ))}
            <div className={rules.length ? "mt-1 border-t border-line pt-2" : ""}>
              <RuleForm categories={ctx.categories} baseCurrency={base} />
            </div>
          </Card>
          <p className="mt-2 px-1 text-xs text-muted">
            The first matching rule decides the category. Amounts are in {base}. “Matches pattern” accepts regular expressions for power users.
          </p>
        </section>
        {rules.length > 0 && (
          <section>
            <SectionTitle>Tidy up the past</SectionTitle>
            <Card className="flex flex-col gap-3">
              <p className="text-sm text-muted">Run your rules over older transactions that don&apos;t have a category yet. Ones you&apos;ve already sorted are left alone.</p>
              <ApplyToPast />
            </Card>
          </section>
        )}
      </div>
    </div>
  );
}
