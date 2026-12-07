import "server-only";
import { getDb } from "./db";
import type { OwnerSettings } from "@/lib/domain/types";

export interface OwnerDoc {
  _id: "owner";
  passwordHash: string;
  baseCurrency: string;
  timeZone: string;
  fxOverrides: Record<string, number>;
  sessionVersion: number;
  createdAt: Date;
}

async function col() {
  return (await getDb()).collection<OwnerDoc>("settings");
}

export async function getOwnerDoc(): Promise<OwnerDoc | null> {
  return (await col()).findOne({ _id: "owner" });
}

export async function isSetupDone(): Promise<boolean> {
  return (await col()).countDocuments({ _id: "owner" }, { limit: 1 }).then((n) => n > 0);
}

/** Atomic: fails with a duplicate key error if an owner already exists. */
export async function insertOwner(doc: Omit<OwnerDoc, "_id">): Promise<void> {
  await (await col()).insertOne({ _id: "owner", ...doc });
}

export async function updateOwner(update: Partial<Omit<OwnerDoc, "_id">>): Promise<void> {
  await (await col()).updateOne({ _id: "owner" }, { $set: update });
}

export async function bumpSessionVersion(): Promise<number> {
  const res = await (await col()).findOneAndUpdate(
    { _id: "owner" },
    { $inc: { sessionVersion: 1 } },
    { returnDocument: "after" },
  );
  return res?.sessionVersion ?? 0;
}

export function publicSettings(doc: OwnerDoc): OwnerSettings & { timeZone: string } {
  return { baseCurrency: doc.baseCurrency, fxOverrides: doc.fxOverrides ?? {}, timeZone: doc.timeZone };
}
