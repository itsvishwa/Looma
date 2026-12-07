"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { bumpSessionVersion, getOwnerDoc, insertOwner, isSetupDone, updateOwner } from "@/lib/server/settings";
import {
  clearFailedLogins,
  endSession,
  loginLockedFor,
  recordFailedLogin,
  requireOwner,
  startSession,
} from "@/lib/server/auth";
import { seedDefaultCategories } from "@/lib/server/categories";
import { isValidCurrency } from "@/lib/money";

export interface FormState {
  error?: string;
  fieldErrors?: Record<string, string>;
  ok?: boolean;
  message?: string;
}

const setupSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters."),
    confirm: z.string(),
    baseCurrency: z.string().refine(isValidCurrency, "Choose a currency."),
    timeZone: z.string().min(1).default("UTC"),
    setupCode: z.string().optional(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The two passwords don't match." });

export async function setupAction(_prev: FormState, form: FormData): Promise<FormState> {
  if (await isSetupDone()) redirect("/login");
  const parsed = setupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  const requiredCode = process.env.SETUP_CODE;
  if (requiredCode && parsed.data.setupCode !== requiredCode) {
    return { fieldErrors: { setupCode: "That setup code isn't right." } };
  }
  let tz = parsed.data.timeZone;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
  } catch {
    tz = "UTC";
  }
  try {
    await insertOwner({
      passwordHash: await bcrypt.hash(parsed.data.password, 12),
      baseCurrency: parsed.data.baseCurrency,
      timeZone: tz,
      fxOverrides: {},
      sessionVersion: 0,
      createdAt: new Date(),
    });
  } catch {
    redirect("/login"); // someone (you, in another tab?) finished setup first
  }
  await seedDefaultCategories();
  await startSession(0);
  redirect("/accounts/new?welcome=1");
}

function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  const owner = await getOwnerDoc();
  if (!owner) redirect("/setup");
  const locked = await loginLockedFor();
  if (locked > 0) {
    return { error: `Too many tries. Take a breath and try again in ${Math.ceil(locked / 60000)} min.` };
  }
  const password = String(form.get("password") ?? "");
  const ok = password.length > 0 && (await bcrypt.compare(password, owner.passwordHash));
  if (!ok) {
    await recordFailedLogin();
    return { error: "That password doesn't match." };
  }
  await clearFailedLogins();
  await startSession(owner.sessionVersion);
  redirect(safeNext(form.get("next")));
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}

export async function logoutEverywhereAction() {
  await requireOwner();
  const sv = await bumpSessionVersion();
  await startSession(sv);
  redirect("/settings?saved=sessions");
}

const pwSchema = z
  .object({ current: z.string(), password: z.string().min(8, "Use at least 8 characters."), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "The two passwords don't match." });

export async function changePasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireOwner();
  const owner = (await getOwnerDoc())!;
  const parsed = pwSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  if (!(await bcrypt.compare(parsed.data.current, owner.passwordHash))) {
    return { fieldErrors: { current: "Your current password doesn't match." } };
  }
  await updateOwner({ passwordHash: await bcrypt.hash(parsed.data.password, 12) });
  const sv = await bumpSessionVersion(); // sign out other devices
  await startSession(sv);
  return { ok: true, message: "Password updated. Other devices were signed out." };
}

export async function setThemeAction(form: FormData) {
  const theme = String(form.get("theme") ?? "system");
  const jar = await cookies();
  if (theme === "light" || theme === "dark") {
    jar.set("looma_theme", theme, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  } else {
    jar.delete("looma_theme");
  }
  redirect("/settings");
}
