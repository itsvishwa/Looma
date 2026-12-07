import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import { UserError } from "./errors";
import type { Person } from "@/lib/domain/types";

interface PersonDoc {
  _id: ObjectId;
  name: string;
  note?: string;
  archived: boolean;
  createdAt: Date;
}

async function col() {
  return (await getDb()).collection<PersonDoc>("people");
}

const toPerson = (d: PersonDoc): Person => ({
  id: d._id.toHexString(),
  name: d.name,
  ...(d.note ? { note: d.note } : {}),
  archived: d.archived,
  createdAt: d.createdAt.toISOString(),
});

export async function listPeople(opts: { includeArchived?: boolean } = {}): Promise<Person[]> {
  const docs = await (await col()).find(opts.includeArchived ? {} : { archived: false }).sort({ name: 1 }).collation({ locale: "en" }).toArray();
  return docs.map(toPerson);
}

export async function getPerson(id: string): Promise<Person | null> {
  if (!ObjectId.isValid(id)) return null;
  const d = await (await col()).findOne({ _id: new ObjectId(id) });
  return d ? toPerson(d) : null;
}

/** Find someone by name (case-insensitive) or add them. */
export async function findOrCreatePerson(name: string): Promise<string> {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!clean) throw new UserError("Enter a name.");
  const c = await col();
  const existing = await c.findOne({ name: clean }, { collation: { locale: "en", strength: 2 } });
  if (existing) {
    if (existing.archived) await c.updateOne({ _id: existing._id }, { $set: { archived: false } });
    return existing._id.toHexString();
  }
  const _id = new ObjectId();
  await c.insertOne({ _id, name: clean, archived: false, createdAt: new Date() });
  return _id.toHexString();
}

export async function updatePerson(id: string, input: { name: string; note?: string }) {
  if (!ObjectId.isValid(id)) return;
  const name = input.name.trim().slice(0, 60);
  if (!name) throw new UserError("Enter a name.");
  await (await col()).updateOne(
    { _id: new ObjectId(id) },
    input.note?.trim() ? { $set: { name, note: input.note.trim().slice(0, 280) } } : { $set: { name }, $unset: { note: "" } },
  );
}

/** Delete if they have no history, otherwise hide them. */
export async function removePerson(id: string): Promise<"deleted" | "archived"> {
  if (!ObjectId.isValid(id)) return "deleted";
  const used = await (await getDb()).collection("transactions").countDocuments({ personId: id }, { limit: 1 });
  if (used) {
    await (await col()).updateOne({ _id: new ObjectId(id) }, { $set: { archived: true } });
    return "archived";
  }
  await (await col()).deleteOne({ _id: new ObjectId(id) });
  return "deleted";
}
