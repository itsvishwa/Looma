"use client";

import { useActionState, useEffect, useState } from "react";
import { setupAction, type FormState } from "@/app/actions/auth";
import { Button, Card, Field, Input } from "@/components/ui";
import { Picker } from "@/components/picker";
import { currencyOptions } from "@/lib/currency-options";
import { Term } from "@/components/term";

function guessCurrency(): string {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region;
    const map: Record<string, string> = {
      LK: "LKR", US: "USD", GB: "GBP", IN: "INR", AU: "AUD", CA: "CAD", SG: "SGD", AE: "AED", JP: "JPY",
      DE: "EUR", FR: "EUR", NL: "EUR", IE: "EUR", IT: "EUR", ES: "EUR", NZ: "NZD",
    };
    return (region && map[region]) || "USD";
  } catch {
    return "USD";
  }
}

export function SetupForm({ currencies, needsCode }: { currencies: string[]; needsCode: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setupAction, {});
  const [currency, setCurrency] = useState("USD");
  const [tz, setTz] = useState("UTC");

  useEffect(() => {
    // Read browser settings after mount to avoid hydration mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCurrency(guessCurrency());
    setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  }, []);

  const fe = state.fieldErrors ?? {};

  return (
    <Card className="p-6">
      <h1 className="text-lg font-semibold">Welcome 👋</h1>
      <p className="mb-6 mt-1 text-sm text-muted">
        Let&apos;s set up your private space. This copy of Looma belongs only to you and your data stays in your own database.
      </p>
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="timeZone" value={tz} />
        <Field label={<Term id="base-currency">Your home currency</Term>} hint="Totals and net worth are shown in this. You can't change it later." htmlFor="baseCurrency" error={fe.baseCurrency}>
          <Picker id="baseCurrency" name="baseCurrency" value={currency} onChange={setCurrency} options={currencyOptions(currencies)} searchPlaceholder="Search currencies" aria-label="Home currency" />
        </Field>
        <Field label="Create a password" htmlFor="password" error={fe.password} hint="At least 8 characters. There's no email reset, so keep it somewhere safe.">
          <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Type it again" htmlFor="confirm" error={fe.confirm}>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
        </Field>
        {needsCode && (
          <Field label="Setup code" htmlFor="setupCode" error={fe.setupCode} hint="The SETUP_CODE you set when deploying.">
            <Input id="setupCode" name="setupCode" autoComplete="off" required />
          </Field>
        )}
        <Button type="submit" disabled={pending} className="mt-2">
          {pending ? "Setting things up…" : "Start using Looma"}
        </Button>
      </form>
    </Card>
  );
}
