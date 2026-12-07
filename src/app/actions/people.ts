"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireOwner } from "@/lib/server/auth";
import { getAccount } from "@/lib/server/accounts";
import { createTransaction } from "@/lib/server/transactions";
import { findOrCreatePerson, removePerson, updatePerson } from "@/lib/server/people";
import { UserError } from "@/lib/server/errors";
import { parseAmount } from "@/lib/money";
import { isIsoDate } from "@/lib/domain/dates";
import { PERSON_ROLES, kindForRole } from "@/lib/domain/types";
import type { FormState } from "./auth";

const schema = z.object({
  name: z.string().trim().min(1, "Who was it with?").max(60),
  role: z.enum(PERSON_ROLES),
  amount: z.string().min(1, "Enter an amount."),
  accountId: z.string().min(1, "Choose an account."),
  date: z.string().refine(isIsoDate, "Choose a date."),
  note: z.string().max(280).optional(),
});

export async function createPersonEntryAction(_prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;
  const account = await getAccount(v.accountId);
  if (!account) return { error: "Choose an account." };
  const amount = parseAmount(v.amount, account.currency);
  if (amount === null || amount <= 0) return { error: "Enter an amount above zero." };
  let personId: string;
  try {
    personId = await findOrCreatePerson(v.name);
    await createTransaction(
      { kind: kindForRole(v.role), personId, personRole: v.role, accountId: account.id, amount, date: v.date, note: v.note },
      settings,
    );
  } catch (e) {
    return { error: e instanceof UserError ? e.message : "Couldn't save. Please try again." };
  }
  revalidatePath("/", "layout");
  redirect(`/people/${personId}?saved=1`);
}

export async function updatePersonAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  try {
    await updatePerson(id, { name: String(form.get("name") ?? ""), note: String(form.get("note") ?? "") });
  } catch (e) {
    return { error: e instanceof UserError ? e.message : "Couldn't save." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

export async function removePersonAction(id: string) {
  await requireOwner();
  await removePerson(id);
  revalidatePath("/", "layout");
  redirect("/people");
}
