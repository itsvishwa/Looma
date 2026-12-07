"use client";

import { useState } from "react";
import { prepayEffect } from "@/lib/domain/loan";
import { formatDate } from "@/lib/domain/dates";
import { formatMoney, parseAmount } from "@/lib/money";
import type { LoanDetails } from "@/lib/domain/types";
import { Input } from "@/components/ui";

/** "What if I pay X extra now?" */
export function PrepayCalculator({
  outstanding,
  loan,
  nextDate,
  currency,
}: {
  outstanding: number;
  loan: Pick<LoanDetails, "principal" | "annualRate" | "rateType" | "emi">;
  nextDate: string;
  currency: string;
}) {
  const [extra, setExtra] = useState("");
  const amount = parseAmount(extra || "", currency);
  const effect = amount && amount > 0 ? prepayEffect(outstanding, loan, loan.emi, nextDate, Math.min(amount, outstanding)) : null;
  const years = (m: number) => (m >= 12 ? `${Math.floor(m / 12)} yr${m >= 24 ? "s" : ""}${m % 12 ? ` ${m % 12} mo` : ""}` : `${m} month${m === 1 ? "" : "s"}`);
  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="prepay" className="px-1 text-sm font-medium">
        What if I paid extra now?
      </label>
      <div className="relative">
        <Input id="prepay" inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="e.g. 200000" className="pr-16" />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted">{currency}</span>
      </div>
      {effect && (
        <p className="rounded-2xl bg-accent-soft px-4 py-3 text-sm">
          {effect.monthsAfter === 0 ? (
            <>That pays it off completely. 🎉</>
          ) : (
            <>
              Keeping the same monthly payment, you&apos;d finish{" "}
              <strong>{effect.monthsSaved > 0 ? `${years(effect.monthsSaved)} sooner` : "about the same time"}</strong>
              {effect.payoffAfter && <> (around {formatDate(effect.payoffAfter, { month: "short", year: "numeric" })})</>} and save about{" "}
              <strong>{formatMoney(effect.interestSaved, currency)}</strong> in interest.
            </>
          )}
        </p>
      )}
    </div>
  );
}
