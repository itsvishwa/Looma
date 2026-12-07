"use client";

import { useActionState, useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { addInstallmentPlanAction, removeInstallmentPlanAction, settleInstallmentPlanAction } from "@/app/actions/cards";
import type { FormState } from "@/app/actions/auth";
import { Button, Field, FormError, Input, Notice } from "@/components/ui";
import { formatMoney, parseAmount, toDecimalString } from "@/lib/money";

/** "Bought something on installments?": the form, folded away until asked for. */
export function AddPlanForm({ accountId, currency, today, trackedSince }: { accountId: string; currency: string; today: string; trackedSince: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>(addInstallmentPlanAction.bind(null, accountId), {});
  const [total, setTotal] = useState("");
  const [months, setMonths] = useState("12");
  const [boughtOn, setBoughtOn] = useState(today);
  const fe = state.fieldErrors ?? {};
  const t = parseAmount(total, currency);
  const n = Number(months);
  const suggested = t && t > 0 && Number.isInteger(n) && n >= 2 ? Math.round(t / n) : null;

  if (!open || state.ok) {
    return (
      <div className="flex flex-col gap-3">
        {state.ok && <Notice>{state.message}</Notice>}
        <Button type="button" variant="soft" onClick={() => setOpen(true)} className="h-10 w-fit px-4 text-sm">
          <Plus size={15} /> Add an installment plan
        </Button>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4 rounded-2xl bg-surface-2 p-4">
      <Field label="What did you buy?" htmlFor="plan-name" error={fe.name}>
        <Input id="plan-name" name="name" placeholder="e.g. Phone" maxLength={60} className="bg-surface" required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount on installments" htmlFor="plan-total" error={fe.total}>
          <Input id="plan-total" name="total" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="e.g. 433000" className="bg-surface" />
        </Field>
        <Field label="Months" htmlFor="plan-months" error={fe.months}>
          <Input id="plan-months" name="months" type="number" min={2} max={120} value={months} onChange={(e) => setMonths(e.target.value)} className="bg-surface" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Bought on" htmlFor="plan-bought" error={fe.boughtOn}>
          <Input id="plan-bought" name="boughtOn" type="date" value={boughtOn} onChange={(e) => setBoughtOn(e.target.value)} className="bg-surface" />
        </Field>
        <Field label="Monthly (optional)" htmlFor="plan-monthly" error={fe.monthly}>
          <Input id="plan-monthly" name="monthly" inputMode="decimal" placeholder={suggested ? toDecimalString(suggested, currency) : "Auto"} className="bg-surface" />
        </Field>
      </div>
      {suggested !== null && <p className="-mt-2 px-1 text-xs text-muted">About {formatMoney(suggested, currency)} a month. If your bank says a slightly different amount, type theirs.</p>}
      {boughtOn >= trackedSince ? (
        <label className="flex items-start gap-3 px-1 text-sm">
          <input type="checkbox" name="record" defaultChecked className="mt-0.5 size-5 shrink-0 accent-[var(--accent)]" />
          <span>
            Also record the purchase on this card
            <span className="block text-xs text-muted">Untick if you&apos;ve already added it. The full price counts as spending on the day you bought it.</span>
          </span>
        </label>
      ) : (
        <p className="px-1 text-xs text-muted">Bought before you started tracking this card, so it&apos;s already in the amount you owed then.</p>
      )}
      <FormError message={state.error} />
      <div className="flex items-center gap-2">
        <Button disabled={pending} className="h-10 px-4 text-sm">
          {pending ? "Adding…" : "Add plan"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} className="h-10 px-3 text-sm">
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Settle early or remove, each with a second tap to confirm. */
export function PlanActions({ accountId, planId, name }: { accountId: string; planId: string; name: string }) {
  const [asking, setAsking] = useState<"settle" | "remove" | null>(null);
  const [pending, start] = useTransition();
  if (asking) {
    return (
      <div className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-3 text-sm">
        <p className="text-muted">
          {asking === "settle"
            ? `Paid off ${name} early? What was left gets billed on your next statement, like normal spending.`
            : `Remove ${name}? Use this only if it was added by mistake: past statements are worked out again without it.`}
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant={asking === "remove" ? "danger" : "primary"}
            disabled={pending}
            onClick={() => start(() => (asking === "settle" ? settleInstallmentPlanAction(accountId, planId) : removeInstallmentPlanAction(accountId, planId)))}
            className="h-10 px-4 text-sm"
          >
            {asking === "settle" ? "Yes, settled" : "Yes, remove"}
          </Button>
          <Button variant="ghost" onClick={() => setAsking(null)} className="h-10 px-3 text-sm">
            Cancel
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-1">
      <Button variant="ghost" onClick={() => setAsking("settle")} className="h-9 px-3 text-sm">
        Settled early
      </Button>
      <Button variant="ghost" onClick={() => setAsking("remove")} className="h-9 px-3 text-sm">
        Remove
      </Button>
    </div>
  );
}
