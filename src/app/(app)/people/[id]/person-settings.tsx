"use client";

import { useActionState } from "react";
import { removePersonAction, updatePersonAction } from "@/app/actions/people";
import type { FormState } from "@/app/actions/auth";
import { Button, Card, Input } from "@/components/ui";

export function PersonSettings({ id, name, note, hasHistory }: { id: string; name: string; note?: string; hasHistory: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updatePersonAction.bind(null, id), {});
  return (
    <details className="rounded-xl2 bg-surface p-2 shadow-soft">
      <summary className="cursor-pointer rounded-2xl px-3 py-3 text-sm text-muted hover:bg-surface-2">Edit or remove</summary>
      <div className="flex flex-col gap-4 p-3">
        <form action={action} className="flex flex-col gap-2">
          <Input name="name" defaultValue={name} aria-label="Name" maxLength={60} required />
          <Input name="note" defaultValue={note} aria-label="Note" placeholder="Note (optional), e.g. cousin" maxLength={280} />
          <div className="flex items-center gap-3">
            <Button type="submit" variant="soft" disabled={pending} className="h-10 text-sm">
              Save
            </Button>
            {state.error && <span className="text-sm text-negative">{state.error}</span>}
            {state.ok && <span className="text-sm text-positive">{state.message}</span>}
          </div>
        </form>
        <Card className="flex flex-col gap-2 bg-surface-2 shadow-none">
          <p className="text-sm text-muted">
            {hasHistory ? "Removing hides them from your list. Their history stays in Activity." : "They have no history, so they'll be deleted."}
          </p>
          <form action={removePersonAction.bind(null, id)}>
            <Button variant="danger" type="submit" className="h-10 text-sm">
              Remove {name}
            </Button>
          </form>
        </Card>
      </div>
    </details>
  );
}
