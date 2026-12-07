import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import type { Rule } from "@/lib/domain/types";

interface RuleDoc extends Omit<Rule, "id" | "createdAt"> {
  _id: ObjectId;
  createdAt: Date;
}

export type RuleInput = Omit<Rule, "id" | "order" | "createdAt">;

async function col() {
  return (await getDb()).collection<RuleDoc>("rules");
}

function toRule(d: RuleDoc): Rule {
  const { _id, createdAt, ...rest } = d;
  return { ...rest, id: _id.toHexString(), createdAt: createdAt.toISOString() };
}

function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "")) as T;
}

export async function listRules(): Promise<Rule[]> {
  return (await (await col()).find().sort({ order: 1, createdAt: 1 }).toArray()).map(toRule);
}

export async function createRule(input: RuleInput): Promise<string> {
  const c = await col();
  const last = await c.find().sort({ order: -1 }).limit(1).next();
  const _id = new ObjectId();
  await c.insertOne({ _id, ...clean(input), order: (last?.order ?? -1) + 1, createdAt: new Date() });
  return _id.toHexString();
}

export async function updateRule(id: string, input: RuleInput) {
  if (!ObjectId.isValid(id)) return;
  const $unset = Object.fromEntries(
    (["kind", "minAmount", "maxAmount", "categoryId", "renameTo"] as const)
      .filter((k) => input[k] === undefined || input[k] === "")
      .map((k) => [k, "" as const]),
  );
  await (await col()).updateOne({ _id: new ObjectId(id) }, { $set: clean(input), $unset });
}

export async function deleteRule(id: string) {
  if (!ObjectId.isValid(id)) return;
  await (await col()).deleteOne({ _id: new ObjectId(id) });
}

/** Swap a rule with its neighbour (rules run top to bottom). */
export async function moveRule(id: string, dir: -1 | 1) {
  const rules = await listRules();
  const i = rules.findIndex((r) => r.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rules.length) return;
  const c = await col();
  // Renumber everything so equal orders can't get stuck.
  const ordered = [...rules];
  [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
  await c.bulkWrite(ordered.map((r, n) => ({ updateOne: { filter: { _id: new ObjectId(r.id) }, update: { $set: { order: n } } } })));
}
