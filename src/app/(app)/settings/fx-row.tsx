"use client";

import { useActionState } from "react";
import { saveFxOverrideAction } from "@/app/actions/settings";
import type { FormState } from "@/app/actions/auth";
import { Input, Button } from "@/components/ui";

function fmtRate(r: number) {
  return r >= 100 ? r.toFixed(2) : r >= 1 ? r.toFixed(4) : r.toPrecision(4);
}

export function FxRow({ code, base, autoRate, override }: { code: string; base: string; autoRate: number | null; override?: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveFxOverrideAction, {});
  return (
    <form action={action} className="flex flex-col gap-1 rounded-2xl bg-surface-2 p-3">
      <input type="hidden" name="code" value={code} />
      <div className="flex items-center gap-3">
        <span className="w-24 shrink-0 text-sm font-medium">1 {code} =</span>
        <Input
          name="rate"
          inputMode="decimal"
          defaultValue={override ?? ""}
          placeholder={autoRate ? fmtRate(autoRate) : "Enter a rate"}
          className="h-10 bg-surface"
          aria-label={`Rate for ${code} in ${base}`}
        />
        <span className="shrink-0 text-sm text-muted">{base}</span>
        <Button variant="soft" disabled={pending} className="h-10 shrink-0 bg-surface px-4 text-sm hover:bg-line">
          Save
        </Button>
      </div>
      <p className="px-1 text-xs text-muted">
        {override
          ? `Using your rate. Clear it and save to go back to automatic${autoRate ? ` (${fmtRate(autoRate)})` : ""}.`
          : autoRate
            ? "Using the automatic daily rate."
            : "No automatic rate available. Please enter one."}
        {state.error && <span className="text-negative"> {state.error}</span>}
        {state.ok && <span className="text-positive"> {state.message}</span>}
      </p>
    </form>
  );
}
