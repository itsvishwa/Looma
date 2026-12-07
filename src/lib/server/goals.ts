import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import type { Goal } from "@/lib/domain/types";

interface GoalDoc extends Omit<Goal, "id" | "createdAt"> {
  _id: ObjectId;
  createdAt: Date;
}

export type GoalInput = Omit<Goal, "id" | "createdAt" | "saved">;

async function col() {
  return (await getDb()).collection<GoalDoc>("goals");
}

const toGoal = ({ _id, createdAt, ...rest }: GoalDoc): Goal => ({ id: _id.toHexString(), ...rest, createdAt: createdAt.toISOString() });

export async function listGoals(): Promise<Goal[]> {
  return (await (await col()).find().sort({ createdAt: 1 }).toArray()).map(toGoal);
}

export async function getGoal(id: string): Promise<Goal | null> {
  if (!ObjectId.isValid(id)) return null;
  const d = await (await col()).findOne({ _id: new ObjectId(id) });
  return d ? toGoal(d) : null;
}

export async function createGoal(input: GoalInput & { saved?: number }): Promise<string> {
  const _id = new ObjectId();
  const { targetDate, ...rest } = input;
  await (await col()).insertOne({ _id, ...rest, ...(targetDate ? { targetDate } : {}), saved: input.saved ?? 0, createdAt: new Date() });
  return _id.toHexString();
}

export async function updateGoal(id: string, input: GoalInput & { saved?: number }) {
  if (!ObjectId.isValid(id)) return;
  const { targetDate, saved, ...rest } = input;
  await (await col()).updateOne(
    { _id: new ObjectId(id) },
    {
      $set: { ...rest, ...(targetDate ? { targetDate } : {}), ...(saved !== undefined ? { saved } : {}) },
      ...(targetDate ? {} : { $unset: { targetDate: "" as const } }),
    },
  );
}

/** Add (or take out, if negative) money saved by hand. */
export async function addToGoal(id: string, amount: number) {
  if (!ObjectId.isValid(id)) return;
  await (await col()).updateOne({ _id: new ObjectId(id) }, [{ $set: { saved: { $max: [0, { $add: ["$saved", amount] }] } } }]);
}

export async function deleteGoal(id: string) {
  if (!ObjectId.isValid(id)) return;
  await (await col()).deleteOne({ _id: new ObjectId(id) });
}
