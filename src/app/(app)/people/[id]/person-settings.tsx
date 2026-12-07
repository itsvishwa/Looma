"use client";

import { useActionState, useState } from "react";
import { removePersonAction, updatePersonAction } from "@/app/actions/people";
import type { FormState } from "@/app/actions/auth";
import { Button, Field, Input } from "@/components/ui";

export function PersonSettings({ id, name, note, hasHistory }: { id: string; name: string; note?: string; hasHistory: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePersonAction.bind(null, id), {});
  const [confirming, setConfirming] = useState(false);
  return (
    <details className="rounded-xl2 bg-surface p-2 shadow-soft">
      <summary className="cursor-pointer rounded-2xl px-3 py-3 text-sm text-muted hover:bg-surface-2">Edit or remove</summary>
      <div className="flex flex-col gap-6 p-3">
        <form action={action} className="flex flex-col gap-4">
          <Field label="Name" htmlFor="person-name">
            <Input id="person-name" name="name" defaultValue={name} maxLength={60} required />
          </Field>
          <Field label="Note" htmlFor="person-note" hint="Optional, e.g. cousin or flatmate.">
            <Input id="person-note" name="note" defaultValue={note} maxLength={280} />
          </Field>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={pending} className="h-10 px-4 text-sm">
              {pending ? "Saving…" : "Save"}
            </Button>
            {state.error && <span className="text-sm text-negative">{state.error}</span>}
            {state.ok && <span className="text-sm text-positive">{state.message}</span>}
          </div>
        </form>
        <div className="flex flex-col gap-3 border-t border-line pt-5">
          <p className="px-1 text-sm text-muted">
            {hasHistory ? "Removing hides them from your list. Their history stays in Activity." : "They have no history, so they'll be deleted."}
          </p>
          {confirming ? (
            <form action={removePersonAction.bind(null, id)} className="flex items-center gap-2">
              <Button variant="danger" type="submit" className="h-10 px-4 text-sm">
                Yes, remove {name}
              </Button>
              <Button variant="ghost" type="button" onClick={() => setConfirming(false)} className="h-10 px-3 text-sm">
                Cancel
              </Button>
            </form>
          ) : (
            <Button variant="danger" type="button" onClick={() => setConfirming(true)} className="h-10 w-fit px-4 text-sm">
              Remove {name}
            </Button>
          )}
        </div>
      </div>
    </details>
  );
}
