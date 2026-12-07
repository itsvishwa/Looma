import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifySession } from "@/lib/auth-token";
import { getOwnerDoc, publicSettings } from "./settings";
import { getDb } from "./db";

/**
 * Data access gate: every page and server action calls this first.
 * Returns the owner's settings or redirects to /login (or /setup on a fresh install).
 */
export const requireOwner = cache(async () => {
  const owner = await getOwnerDoc();
  if (!owner) redirect("/setup");
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  if (!session || session.sv !== owner.sessionVersion) redirect("/login");
  return publicSettings(owner);
});

export async function startSession(sessionVersion: number) {
  const token = await signSession({ sv: sessionVersion });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

// ——— Login throttling: max 5 failed attempts per 15 minutes ———
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 5;

export async function loginLockedFor(): Promise<number> {
  const db = await getDb();
  const since = new Date(Date.now() - WINDOW_MS);
  const fails = await db
    .collection<{ at: Date }>("loginAttempts")
    .find({ at: { $gte: since } })
    .sort({ at: 1 })
    .toArray();
  if (fails.length < MAX_FAILS) return 0;
  const unlockAt = fails[fails.length - MAX_FAILS].at.getTime() + WINDOW_MS;
  return Math.max(0, unlockAt - Date.now());
}

export async function recordFailedLogin() {
  const db = await getDb();
  await db.collection("loginAttempts").insertOne({ at: new Date() });
}

export async function clearFailedLogins() {
  const db = await getDb();
  await db.collection("loginAttempts").deleteMany({});
}
