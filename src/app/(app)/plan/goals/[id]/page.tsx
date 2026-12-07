import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { loadContext } from "@/lib/server/context";
import { getGoal } from "@/lib/server/goals";
import { deleteGoalAction, updateGoalAction } from "@/app/actions/goals";
import { GoalForm } from "@/components/goal-form";
import { Button, Card, PageHeader } from "@/components/ui";
import { goalAccountOptions } from "@/lib/goal-accounts";
import { toDecimalString } from "@/lib/money";

export const metadata = { title: "Edit goal" };

export default async function GoalPage({ params }: PageProps<"/plan/goals/[id]">) {
  const { id } = await params;
  const [ctx, goal] = await Promise.all([loadContext(), getGoal(id)]);
  if (!goal) notFound();
  const base = ctx.settings.baseCurrency;
  return (
    <div className="fade-in mx-auto max-w-lg">
      <Link href="/plan#goals" className="-ml-2 mb-4 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink">
        <ChevronLeft size={16} /> Plan
      </Link>
      <PageHeader title={`${goal.icon} ${goal.name}`} />
      <GoalForm
        editing
        action={updateGoalAction.bind(null, id)}
        accounts={goalAccountOptions(ctx.accounts)}
        baseCurrency={base}
        initial={{
          name: goal.name,
          icon: goal.icon,
          target: toDecimalString(goal.target, base),
          targetDate: goal.targetDate,
          accountIds: goal.accountIds,
          saved: goal.saved ? toDecimalString(goal.saved, base) : "",
        }}
      />
      <Card className="mt-8 flex flex-col gap-3">
        <p className="font-medium">Remove this goal</p>
        <p className="text-sm text-muted">Your accounts and transactions aren&apos;t touched.</p>
        <form action={deleteGoalAction.bind(null, id)}>
          <Button variant="danger" type="submit">
            Delete goal
          </Button>
        </form>
      </Card>
    </div>
  );
}
