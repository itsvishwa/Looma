"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import type { FormState } from "@/app/actions/auth";

/**
 * Like useActionState, but submitting doesn't clear the form. React resets a form after its
 * action runs, which would wipe what you typed when the server sends back an error.
 */
export function useFormAction(action: (prev: FormState, form: FormData) => Promise<FormState>) {
  const [state, run, pending] = useActionState(action, {});
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => run(form));
  }
  return [state, onSubmit, pending] as const;
}
