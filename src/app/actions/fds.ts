"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/server/auth";
import { closeFd, renewFd } from "@/lib/server/fds";
import { UserError } from "@/lib/server/errors";
import type { FormState } from "./auth";

export async function closeFdAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const payout = String(form.get("payout") ?? "");
  if (!payout) return { error: "Choose where the money went." };
  try {
    await closeFd(id, payout, settings);
  } catch (e) {
    return { error: e instanceof UserError ? e.message : "Couldn't close it. Please try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Closed. The money is in your account now. 🌱" };
}

export async function renewFdAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const settings = await requireOwner();
  const raw = String(form.get("rate") ?? "").trim();
  const rate = raw ? Number(raw) : undefined;
  if (rate !== undefined && (!Number.isFinite(rate) || rate < 0 || rate > 100)) return { error: "Enter a percentage like 9.5." };
  try {
    await renewFd(id, settings, rate);
  } catch (e) {
    return { error: e instanceof UserError ? e.message : "Couldn't renew it. Please try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Renewed for another term. 🌱" };
}
