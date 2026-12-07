"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/server/auth";
import { updateOwner } from "@/lib/server/settings";
import { createCategory, updateCategory } from "@/lib/server/categories";
import { isValidCurrency } from "@/lib/money";
import type { FormState } from "./auth";

export async function saveFxOverrideAction(_prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const code = String(form.get("code") ?? "").toUpperCase();
  const raw = String(form.get("rate") ?? "").replace(/,/g, "").trim();
  if (!isValidCurrency(code) || code === settings.baseCurrency) return { error: "Unknown currency." };
  const overrides = { ...settings.fxOverrides };
  if (raw === "") {
    delete overrides[code];
  } else {
    const rate = Number(raw);
    if (!Number.isFinite(rate) || rate <= 0) return { error: "Enter a number above zero." };
    overrides[code] = rate;
  }
  await updateOwner({ fxOverrides: overrides });
  revalidatePath("/", "layout");
  return { ok: true, message: raw === "" ? "Using the automatic rate again." : "Saved." };
}

const catSchema = z.object({
  name: z.string().trim().min(1, "Give it a name.").max(40),
  icon: z.string().trim().min(1).max(8).default("•"),
  kind: z.enum(["expense", "income"]),
});

export async function createCategoryAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const parsed = catSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const color = String(form.get("color") ?? "#C7B5A3");
  await createCategory({ ...parsed.data, color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#C7B5A3" });
  revalidatePath("/", "layout");
  return { ok: true, message: "Added." };
}

export async function updateCategoryAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const name = String(form.get("name") ?? "").trim();
  const icon = String(form.get("icon") ?? "").trim();
  if (!name) return { error: "Give it a name." };
  await updateCategory(id, { name: name.slice(0, 40), icon: (icon || "•").slice(0, 8) });
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

export async function setCategoryArchivedAction(id: string, archived: boolean) {
  await requireOwner();
  await updateCategory(id, { archived });
  revalidatePath("/", "layout");
}
