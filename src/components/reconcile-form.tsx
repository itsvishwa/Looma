"use client";

import { useActionState, useState } from "react";
import type { FormState } from "@/app/actions/auth";
import { Button, FormError, Input } from "./ui";
import { Term } from "./term";

export function ReconcileForm({
  action,
  isCard,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  isCard: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, {});
  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="soft" className="h-9 px-4 text-sm" onClick={() => setOpen(true)}>
          Doesn&apos;t match your bank?
        </Button>
        {state.ok && <span className="text-sm text-positive">{state.message}</span>}
      </div>
    );
  }
  return (
    <form
      action={formAction}
      className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-4"
    >
      <label htmlFor="actual" className="text-sm font-medium">
        <Term id="reconcile">{isCard ? "What does your bank say you owe?" : "What does your bank app show?"}</Term>
      </label>
      <div className="flex gap-2">
        <Input id="actual" name="actual" inputMode="decimal" placeholder="0.00" autoFocus className="bg-surface" />
        <Button type="submit" disabled={pending} className="shrink-0">
          {pending ? "…" : "Update"}
        </Button>
      </div>
      <p className="text-xs text-muted">
        We&apos;ll add a small <Term id="adjustment">balance check</Term> entry for the difference. Nothing else changes.
      </p>
      <FormError message={state.error ?? state.fieldErrors?.actual} />
      {state.ok && (
        <p className="text-sm text-positive">
          {state.message}{" "}
          <button type="button" className="underline" onClick={() => setOpen(false)}>
            Close
          </button>
        </p>
      )}
    </form>
  );
}
