"use client";

import { useActionState } from "react";
import { changePasswordAction, type FormState } from "@/app/actions/auth";
import { Button, Field, Input } from "@/components/ui";

export function PasswordForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(changePasswordAction, {});
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="font-medium">Change password</p>
      <Field label="Current password" htmlFor="current" error={fe.current}>
        <Input id="current" name="current" type="password" autoComplete="current-password" required />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="New password" htmlFor="password" error={fe.password}>
          <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Type it again" htmlFor="confirm" error={fe.confirm}>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
        </Field>
      </div>
      {state.ok && <p className="text-sm text-positive">{state.message}</p>}
      <Button type="submit" variant="soft" disabled={pending} className="self-start">
        {pending ? "Updating…" : "Update password"}
      </Button>
    </form>
  );
}
