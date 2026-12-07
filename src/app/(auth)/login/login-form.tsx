"use client";

import { useActionState } from "react";
import { loginAction, type FormState } from "@/app/actions/auth";
import { Button, Card, FormError, Input } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {});
  return (
    <Card className="p-6">
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <label htmlFor="password" className="px-1 text-sm font-medium">
          Welcome back
        </label>
        <Input id="password" name="password" type="password" placeholder="Your password" autoComplete="current-password" autoFocus required />
        <FormError message={state.error} />
        <Button type="submit" disabled={pending}>
          {pending ? "Opening…" : "Open Looma"}
        </Button>
      </form>
    </Card>
  );
}
