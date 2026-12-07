import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { createGoalAction } from "@/app/actions/goals";
import { GoalForm } from "@/components/goal-form";
import { PageHeader } from "@/components/ui";
import { goalAccountOptions } from "@/lib/goal-accounts";

export const metadata = { title: "New goal" };

export default async function NewGoalPage() {
  const ctx = await loadContext();
  return (
    <div className="fade-in mx-auto max-w-lg">
      <Link href="/plan#goals" className="-ml-2 mb-4 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
        <ChevronLeft size={16} /> Plan
      </Link>
      <PageHeader title="New goal" subtitle="Something worth saving for." />
      <GoalForm
        action={createGoalAction}
        accounts={goalAccountOptions(ctx.accounts)}
        baseCurrency={ctx.settings.baseCurrency}
        initial={{ name: "", icon: "🎯", target: "", accountIds: [], saved: "" }}
      />
    </div>
  );
}
