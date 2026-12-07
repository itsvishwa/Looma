"use client";

import { useActionState } from "react";
import { closeFdAction, renewFdAction } from "@/app/actions/fds";
import type { FormState } from "@/app/actions/auth";
import { Button, Input, Notice } from "@/components/ui";
import { Picker } from "@/components/picker";

export function MaturedActions({
  id,
  payoutAccountId,
  accounts,
  rate,
}: {
  id: string;
  payoutAccountId?: string;
  accounts: Array<{ id: string; name: string }>;
  rate: number;
}) {
  const [closeState, close, closing] = useActionState<FormState, FormData>(closeFdAction.bind(null, id), {});
  const [renewState, renew, renewing] = useActionState<FormState, FormData>(renewFdAction.bind(null, id), {});
  const done = closeState.ok ? closeState.message : renewState.ok ? renewState.message : null;
  if (done) return <Notice>{done}</Notice>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <form action={close} className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-3">
        <p className="text-sm font-medium">Take the money out</p>
        <Picker
          name="payout"
          size="sm"
          defaultValue={payoutAccountId ?? accounts[0]?.id ?? ""}
          aria-label="Paid into"
          options={accounts.map((a) => ({ value: a.id, label: `Into ${a.name}` }))}
        />
        <Button disabled={closing || accounts.length === 0} className="h-10 px-4 text-sm">
          {closing ? "Closing…" : "Close the deposit"}
        </Button>
        {closeState.error && <p className="text-sm text-negative">{closeState.error}</p>}
      </form>
      <form action={renew} className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-3">
        <p className="text-sm font-medium">Lock it in again</p>
        <div className="relative">
          <Input name="rate" inputMode="decimal" defaultValue={rate} aria-label="New interest rate" className="h-10 bg-surface pr-24 text-sm" />
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-muted">% per year</span>
        </div>
        <Button variant="soft" disabled={renewing} className="h-10 bg-surface px-4 text-sm hover:bg-line">
          {renewing ? "Renewing…" : "Renew for the same term"}
        </Button>
        {renewState.error && <p className="text-sm text-negative">{renewState.error}</p>}
      </form>
    </div>
  );
}
