import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import { deleteImportBatch } from "./transactions";
import type { ImportMapping, ImportTemplate } from "@/lib/domain/types";

// ——— Templates: "this is how my bank's file looks" ———

interface TemplateDoc {
  _id: ObjectId;
  name: string;
  signature: string;
  mapping: ImportMapping;
  accountId?: string;
  createdAt: Date;
}

async function templates() {
  return (await getDb()).collection<TemplateDoc>("importTemplates");
}

function toTemplate(d: TemplateDoc): ImportTemplate {
  return { id: d._id.toHexString(), name: d.name, signature: d.signature, mapping: d.mapping, accountId: d.accountId, createdAt: d.createdAt.toISOString() };
}

export async function listTemplates(): Promise<ImportTemplate[]> {
  return (await (await templates()).find().sort({ name: 1 }).toArray()).map(toTemplate);
}

/** Save (or update, matched by name) a template. */
export async function saveTemplate(input: { name: string; signature: string; mapping: ImportMapping; accountId?: string }) {
  await (await templates()).updateOne(
    { name: input.name },
    {
      $set: { signature: input.signature, mapping: input.mapping, ...(input.accountId ? { accountId: input.accountId } : {}) },
      $setOnInsert: { _id: new ObjectId(), createdAt: new Date() },
    },
    { upsert: true },
  );
}

export async function deleteTemplate(id: string) {
  if (!ObjectId.isValid(id)) return;
  await (await templates()).deleteOne({ _id: new ObjectId(id) });
}

// ——— Batches: one per import, so it can be undone ———

interface BatchDoc {
  _id: ObjectId;
  accountId: string;
  fileName: string;
  count: number;
  createdAt: Date;
}

async function batches() {
  return (await getDb()).collection<BatchDoc>("importBatches");
}

export async function createBatch(input: { accountId: string; fileName: string }): Promise<string> {
  const _id = new ObjectId();
  await (await batches()).insertOne({ _id, ...input, count: 0, createdAt: new Date() });
  return _id.toHexString();
}

export async function setBatchCount(id: string, count: number) {
  await (await batches()).updateOne({ _id: new ObjectId(id) }, { $set: { count } });
}

export async function recentBatches(limit = 8) {
  const docs = await (await batches()).find({ count: { $gt: 0 } }).sort({ createdAt: -1 }).limit(limit).toArray();
  return docs.map((d) => ({ id: d._id.toHexString(), accountId: d.accountId, fileName: d.fileName, count: d.count, createdAt: d.createdAt.toISOString() }));
}

/** Remove every transaction from an import. */
export async function undoBatch(id: string): Promise<number> {
  if (!ObjectId.isValid(id)) return 0;
  const removed = await deleteImportBatch(id);
  await (await batches()).deleteOne({ _id: new ObjectId(id) });
  return removed;
}

export async function exportAutomation() {
  const db = await getDb();
  const strip = <T extends { _id: ObjectId }>(docs: T[]) => docs.map(({ _id, ...rest }) => ({ id: _id.toHexString(), ...rest }));
  const [recurring, rules, budgets, tpl, people, goals] = await Promise.all(
    ["recurring", "rules", "budgets", "importTemplates", "people", "goals"].map((n) => db.collection(n).find().toArray()),
  );
  return {
    recurring: strip(recurring),
    rules: strip(rules),
    budgets: strip(budgets),
    importTemplates: strip(tpl),
    people: strip(people),
    goals: strip(goals),
  };
}
