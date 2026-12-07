"use client";

import { useActionState, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import type { FormState } from "@/app/actions/auth";
import { applyRulesToPastAction, createRuleAction, deleteRuleAction, moveRuleAction, updateRuleAction } from "@/app/actions/plan";
import type { Category, Rule } from "@/lib/domain/types";
import { toDecimalString } from "@/lib/money";
import { Input, cn } from "@/components/ui";
import { Picker } from "@/components/picker";

const MATCH_LABEL: Record<Rule["match"], string> = {
  contains: "contains",
  starts: "starts with",
  equals: "is exactly",
  regex: "matches pattern",
};

export function RuleForm({
  categories,
  baseCurrency,
  rule,
  onDone,
}: {
  categories: Category[];
  baseCurrency: string;
  rule?: Rule;
  onDone?: () => void;
}) {
  const [key, setKey] = useState(0);
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, form) => {
    const res = rule ? await updateRuleAction(rule.id, prev, form) : await createRuleAction(prev, form);
    if (res.ok) {
      if (rule) onDone?.();
      else setKey((k) => k + 1); // clear the form for the next rule
    }
    return res;
  }, {});
  const [showAmounts, setShowAmounts] = useState(rule?.minAmount !== undefined || rule?.maxAmount !== undefined);
  return (
    <form key={key} action={action} className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-3">
      <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
        <Picker
          name="match"
          size="sm"
          defaultValue={rule?.match ?? "contains"}
          aria-label="How to match"
          options={(Object.keys(MATCH_LABEL) as Rule["match"][]).map((m) => ({ value: m, label: `Payee ${MATCH_LABEL[m]}` }))}
        />
        <Input name="pattern" defaultValue={rule?.pattern} placeholder="e.g. keells" aria-label="Words to look for" required maxLength={120} className="h-10 bg-surface text-sm" />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Picker
          name="categoryId"
          size="sm"
          defaultValue={rule?.categoryId ?? ""}
          aria-label="Set category"
          placeholder="Set category"
          searchPlaceholder="Search categories"
          options={[
            { value: "", label: "Don't change category" },
            ...categories.map((c) => ({ value: c.id, label: c.name, icon: c.icon, group: c.kind === "income" ? "Income" : "Spending" })),
          ]}
        />
        <Input name="renameTo" defaultValue={rule?.renameTo} placeholder="Rename payee to (optional)" aria-label="Rename payee to" maxLength={80} className="h-10 bg-surface text-sm" />
      </div>
      {showAmounts ? (
        <div className="grid grid-cols-[1fr_1fr_8rem] gap-2">
          <Input name="minAmount" inputMode="decimal" placeholder="From amount" aria-label="Smallest amount" defaultValue={rule?.minAmount !== undefined ? toDecimalString(rule.minAmount, baseCurrency) : ""} className="h-10 bg-surface text-sm" />
          <Input name="maxAmount" inputMode="decimal" placeholder="To amount" aria-label="Largest amount" defaultValue={rule?.maxAmount !== undefined ? toDecimalString(rule.maxAmount, baseCurrency) : ""} className="h-10 bg-surface text-sm" />
          <Picker
            name="kind"
            size="sm"
            defaultValue={rule?.kind ?? "any"}
            aria-label="Only for"
            options={[
              { value: "any", label: "Any type" },
              { value: "expense", label: "Expenses" },
              { value: "income", label: "Income" },
            ]}
          />
        </div>
      ) : (
        <>
          <input type="hidden" name="kind" value="any" />
          <button type="button" onClick={() => setShowAmounts(true)} className="w-fit px-1 text-left text-xs text-muted hover:text-ink">
            + Only for certain amounts or types
          </button>
        </>
      )}
      <div className="flex items-center gap-2">
        <button disabled={pending} className="h-9 rounded-full bg-accent px-4 text-sm font-medium text-accent-ink hover:opacity-90">
          {rule ? "Save" : "Add rule"}
        </button>
        {rule && (
          <button type="button" onClick={onDone} className="h-9 px-3 text-sm text-muted hover:text-ink">
            Cancel
          </button>
        )}
        {state.error && <span className="text-sm text-negative">{state.error}</span>}
      </div>
    </form>
  );
}

export function RuleRow({
  rule,
  categories,
  baseCurrency,
  first,
  last,
}: {
  rule: Rule;
  categories: Category[];
  baseCurrency: string;
  first: boolean;
  last: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  if (editing) return <RuleForm rule={rule} categories={categories} baseCurrency={baseCurrency} onDone={() => setEditing(false)} />;
  const cat = categories.find((c) => c.id === rule.categoryId);
  const range =
    rule.minAmount !== undefined || rule.maxAmount !== undefined
      ? ` · ${rule.minAmount !== undefined ? toDecimalString(rule.minAmount, baseCurrency) : "0"}–${rule.maxAmount !== undefined ? toDecimalString(rule.maxAmount, baseCurrency) : "any"}`
      : "";
  return (
    <div className={cn("flex items-center gap-3 rounded-2xl px-3 py-2.5", pending && "opacity-50")}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">
          <span className="text-muted">Payee {MATCH_LABEL[rule.match]}</span> <span className="font-medium">“{rule.pattern}”</span>
          <span className="text-muted">
            {rule.kind ? ` · ${rule.kind === "income" ? "income" : "expenses"}` : ""}
            {range}
          </span>
        </p>
        <p className="truncate text-sm">
          →{" "}
          {cat && (
            <span>
              {cat.icon} {cat.name}
            </span>
          )}
          {cat && rule.renameTo && <span className="text-muted"> · </span>}
          {rule.renameTo && <span>rename to “{rule.renameTo}”</span>}
        </p>
      </div>
      <div className="flex shrink-0 items-center">
        <IconBtn label="Move up" disabled={first || pending} onClick={() => start(() => moveRuleAction(rule.id, -1))}>
          <ArrowUp size={14} />
        </IconBtn>
        <IconBtn label="Move down" disabled={last || pending} onClick={() => start(() => moveRuleAction(rule.id, 1))}>
          <ArrowDown size={14} />
        </IconBtn>
        <IconBtn label="Edit" onClick={() => setEditing(true)}>
          <Pencil size={14} />
        </IconBtn>
        <IconBtn label="Delete" danger disabled={pending} onClick={() => start(() => deleteRuleAction(rule.id))}>
          <Trash2 size={14} />
        </IconBtn>
      </div>
    </div>
  );
}

function IconBtn({ label, onClick, disabled, danger, children }: { label: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn("rounded-full p-1.5 text-muted hover:bg-surface-2 disabled:opacity-30", danger ? "hover:text-negative" : "hover:text-ink")}
    >
      {children}
    </button>
  );
}

export function ApplyToPast() {
  const [state, action, pending] = useActionState<FormState, FormData>(() => applyRulesToPastAction(), {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <button disabled={pending} className="h-9 rounded-full bg-surface-2 px-4 text-sm hover:bg-line">
        {pending ? "Sorting…" : "Sort past uncategorised transactions"}
      </button>
      {state.message && <span className="text-sm text-muted">{state.message}</span>}
    </form>
  );
}
