import "server-only";
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import type { Category } from "@/lib/domain/types";

interface CategoryDoc {
  _id: ObjectId;
  name: string;
  kind: "expense" | "income";
  icon: string;
  color: string;
  archived: boolean;
  order: number;
}

async function col() {
  return (await getDb()).collection<CategoryDoc>("categories");
}

function toCategory(d: CategoryDoc): Category {
  return { id: d._id.toHexString(), name: d.name, kind: d.kind, icon: d.icon, color: d.color, archived: d.archived, order: d.order };
}

export const DEFAULT_CATEGORIES: Array<Omit<CategoryDoc, "_id" | "archived" | "order">> = [
  { name: "Groceries", kind: "expense", icon: "🥬", color: "#7FA99B" },
  { name: "Dining out", kind: "expense", icon: "🍜", color: "#D3A6A1" },
  { name: "Transport", kind: "expense", icon: "🚌", color: "#8FA7C9" },
  { name: "Fuel", kind: "expense", icon: "⛽", color: "#A8A39A" },
  { name: "Bills & utilities", kind: "expense", icon: "💡", color: "#D9B97A" },
  { name: "Rent / housing", kind: "expense", icon: "🏠", color: "#C9A27E" },
  { name: "Shopping", kind: "expense", icon: "🛍️", color: "#B79CC4" },
  { name: "Health", kind: "expense", icon: "🩺", color: "#9DB8A8" },
  { name: "Education", kind: "expense", icon: "📚", color: "#93B5C6" },
  { name: "Entertainment", kind: "expense", icon: "🎬", color: "#B79CC4" },
  { name: "Subscriptions", kind: "expense", icon: "🔁", color: "#8FA7C9" },
  { name: "Family & gifts", kind: "expense", icon: "🎁", color: "#D3A6A1" },
  { name: "Travel", kind: "expense", icon: "✈️", color: "#93B5C6" },
  { name: "Fees & interest", kind: "expense", icon: "🏦", color: "#A8A39A" },
  { name: "Other", kind: "expense", icon: "•", color: "#C7B5A3" },
  { name: "Salary", kind: "income", icon: "💼", color: "#7FA99B" },
  { name: "Freelance", kind: "income", icon: "🧑‍💻", color: "#9DB8A8" },
  { name: "Interest earned", kind: "income", icon: "🌱", color: "#9DB8A8" },
  { name: "Gifts received", kind: "income", icon: "🎁", color: "#D3A6A1" },
  { name: "Other income", kind: "income", icon: "•", color: "#C7B5A3" },
];

export async function seedDefaultCategories() {
  const c = await col();
  if ((await c.countDocuments({}, { limit: 1 })) > 0) return;
  await c.insertMany(
    DEFAULT_CATEGORIES.map((cat, i) => ({ _id: new ObjectId(), ...cat, archived: false, order: i })),
  );
}

export async function listCategories(opts: { includeArchived?: boolean } = {}): Promise<Category[]> {
  const c = await col();
  const docs = await c
    .find(opts.includeArchived ? {} : { archived: false })
    .sort({ kind: 1, order: 1, name: 1 })
    .toArray();
  return docs.map(toCategory);
}

export async function createCategory(input: Pick<Category, "name" | "kind" | "icon" | "color">): Promise<string> {
  const c = await col();
  const last = await c.find({ kind: input.kind }).sort({ order: -1 }).limit(1).next();
  const _id = new ObjectId();
  await c.insertOne({ _id, ...input, archived: false, order: (last?.order ?? 0) + 1 });
  return _id.toHexString();
}

export async function updateCategory(id: string, input: Partial<Pick<Category, "name" | "icon" | "color" | "archived">>) {
  if (!ObjectId.isValid(id)) return;
  await (await col()).updateOne({ _id: new ObjectId(id) }, { $set: input });
}

export async function categoryExists(id: string, kind: "expense" | "income"): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false;
  return (await (await col()).countDocuments({ _id: new ObjectId(id), kind }, { limit: 1 })) > 0;
}
