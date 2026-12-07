"use client";

import { useActionState, useState, useTransition } from "react";
import { createCategoryAction, setCategoryArchivedAction, updateCategoryAction } from "@/app/actions/settings";
import type { FormState } from "@/app/actions/auth";
import type { Category } from "@/lib/domain/types";
import { Input, cn } from "@/components/ui";

export function CategoryRow({ category }: { category: Category }) {
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [state, action] = useActionState<FormState, FormData>(updateCategoryAction.bind(null, category.id), {});
  const [openedWith, setOpenedWith] = useState<FormState | null>(null);
  if (editing && (state === openedWith || !state.ok)) {
    return (
      <form action={action} className="flex items-center gap-2 rounded-2xl bg-surface-2 p-2">
        <Input name="icon" defaultValue={category.icon} className="h-10 w-14 bg-surface text-center" aria-label="Emoji" maxLength={8} />
        <Input name="name" defaultValue={category.name} className="h-10 bg-surface" aria-label="Name" autoFocus maxLength={40} />
        <button className="h-10 shrink-0 rounded-full bg-accent px-4 text-sm text-accent-ink">Save</button>
        <button type="button" onClick={() => setEditing(false)} className="h-10 shrink-0 px-2 text-sm text-muted">
          Cancel
        </button>
      </form>
    );
  }
  return (
    <div className={cn("flex items-center gap-3 rounded-2xl px-3 py-2", category.archived && "opacity-50")}>
      <span className="flex size-9 items-center justify-center rounded-full text-lg" style={{ background: category.color + "33" }}>
        {category.icon}
      </span>
      <span className="flex-1 truncate">{category.name}</span>
      <button
        type="button"
        onClick={() => {
          setOpenedWith(state);
          setEditing(true);
        }}
        className="text-sm text-muted hover:text-ink"
      >
        Edit
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(() => setCategoryArchivedAction(category.id, !category.archived))}
        className="text-sm text-muted hover:text-ink"
      >
        {category.archived ? "Show" : "Hide"}
      </button>
    </div>
  );
}

export function NewCategoryForm({ kind }: { kind: "expense" | "income" }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createCategoryAction, {});
  return (
    <form action={action} className="mt-1 flex items-center gap-2 border-t border-line p-2 pt-3">
      <input type="hidden" name="kind" value={kind} />
      <Input name="icon" placeholder="🙂" className="h-10 w-14 text-center" aria-label="Emoji" maxLength={8} />
      <Input name="name" placeholder={kind === "income" ? "New income category" : "New category"} className="h-10" aria-label="Name" required maxLength={40} />
      <button disabled={pending} className="h-10 shrink-0 rounded-full bg-surface-2 px-4 text-sm hover:bg-line">
        Add
      </button>
      {state.error && <span className="text-sm text-negative">{state.error}</span>}
    </form>
  );
}
