"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { FileSpreadsheet, Trash2, Undo2 } from "lucide-react";
import { deleteTemplateAction, undoImportAction } from "@/app/actions/import";
import { cn } from "@/components/ui";

export function RecentImports({
  items,
}: {
  items: Array<{ id: string; fileName: string; count: number; when: string; accountName: string }>;
}) {
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <ul className="flex flex-col">
      {items.map((b) => (
        <li key={b.id} className={cn("flex items-center gap-3 rounded-2xl px-3 py-3", pending && asking === b.id && "opacity-50")}>
          <FileSpreadsheet size={18} className="shrink-0 text-muted" />
          <Link href={`/transactions?batch=${b.id}`} className="min-w-0 flex-1 hover:underline">
            <span className="block truncate font-medium">{b.fileName}</span>
            <span className="block truncate text-sm text-muted">
              {b.count} into {b.accountName} · {b.when}
            </span>
          </Link>
          {asking === b.id ? (
            <span className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={pending}
                onClick={() => start(async () => void (await undoImportAction(b.id)))}
                className="h-8 rounded-full bg-surface-2 px-3 text-sm font-medium text-negative hover:bg-line"
              >
                Remove {b.count}
              </button>
              <button type="button" onClick={() => setAsking(null)} className="h-8 px-2 text-sm text-muted hover:text-ink">
                Keep
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setAsking(b.id)} className="flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm text-muted hover:bg-surface-2 hover:text-ink">
              <Undo2 size={14} /> Undo
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function TemplateList({ items }: { items: Array<{ id: string; name: string }> }) {
  const [pending, start] = useTransition();
  return (
    <ul className={cn("flex flex-col", pending && "opacity-60")}>
      {items.map((t) => (
        <li key={t.id} className="flex items-center gap-3 rounded-2xl px-3 py-2.5">
          <span className="min-w-0 flex-1 truncate">{t.name}</span>
          <button
            type="button"
            aria-label={`Delete template ${t.name}`}
            onClick={() => start(() => deleteTemplateAction(t.id))}
            className="rounded-full p-1.5 text-muted hover:bg-surface-2 hover:text-negative"
          >
            <Trash2 size={14} />
          </button>
        </li>
      ))}
    </ul>
  );
}
