
import { loadContext } from "@/lib/server/context";
import { createGoalAction } from "@/app/actions/goals";
import { GoalForm } from "@/components/goal-form";
import { PageHeader, BackLink } from "@/components/ui";
import { goalAccountOptions } from "@/lib/goal-accounts";

export const metadata = { title: "New goal" };

export default async function NewGoalPage() {
  const ctx = await loadContext();
  return (
    <div className="fade-in mx-auto max-w-lg">
      <BackLink href="/plan#goals">Plan</BackLink>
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
