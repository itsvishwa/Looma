"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOwner } from "@/lib/server/auth";
import { getAccount, listAccounts } from "@/lib/server/accounts";
import { listRules } from "@/lib/server/rules";
import { createBatch, deleteTemplate, saveTemplate, setBatchCount, undoBatch } from "@/lib/server/imports";
import { createTransaction, existingFingerprints, postingsBetween, recentPayees } from "@/lib/server/transactions";
import { UserError } from "@/lib/server/errors";
import { applyRules, normalizeText } from "@/lib/domain/rules";
import { fingerprints } from "@/lib/domain/import";
import { addDays, daysBetween, isIsoDate } from "@/lib/domain/dates";

const MAX_ROWS = 3000;

const rowSchema = z.object({
  date: z.string().refine(isIsoDate),
  description: z.string().max(500),
  amount: z.number().int().refine((n) => n !== 0),
});

export interface PreviewRow {
  fingerprint: string;
  date: string;
  description: string;
  amount: number;
  /** new: ready to add. duplicate: already imported. possible: looks like something you typed in by hand. */
  status: "new" | "duplicate" | "possible";
  match?: { date: string; payee?: string };
  kind: "expense" | "income" | "transfer";
  categoryId?: string;
  payee: string;
  /** For transfers: the other account. */
  otherAccountId?: string;
}

export async function previewImportAction(
  accountId: string,
  input: Array<{ date: string; description: string; amount: number }>,
): Promise<{ rows?: PreviewRow[]; error?: string }> {
  await requireOwner();
  const account = await getAccount(accountId);
  if (!account) return { error: "Choose the account this statement is for." };
  const parsed = z.array(rowSchema).max(MAX_ROWS).safeParse(input);
  if (!parsed.success) return { error: `Couldn't read the rows. (At most ${MAX_ROWS} at a time.)` };
  const rows = parsed.data;
  if (rows.length === 0) return { error: "No rows with a date and an amount were found." };

  const fps = fingerprints(accountId, rows);
  const dates = rows.map((r) => r.date).sort();
  const [existing, nearby, rules, payees, accounts] = await Promise.all([
    existingFingerprints(fps),
    postingsBetween(accountId, addDays(dates[0], -3), addDays(dates.at(-1)!, 3)),
    listRules(),
    recentPayees(500),
    listAccounts(),
  ]);
  const knownPayee = new Map(payees.filter((p) => p.categoryId).map((p) => [normalizeText(p.payee), p]));
  // For card payments: the account you usually pay this card from.
  const payFrom = accounts.find((a) => a.id !== accountId && a.currency === account.currency && a.type === "bank");
  const claimed = new Set<string>();

  const out: PreviewRow[] = rows.map((r, i) => {
    let status: PreviewRow["status"] = existing.has(fps[i]) ? "duplicate" : "new";
    let match: PreviewRow["match"];
    if (status === "new") {
      const m = nearby.find((p) => !claimed.has(p.id) && p.amount === r.amount && Math.abs(daysBetween(p.date, r.date)) <= 3);
      if (m) {
        claimed.add(m.id);
        status = "possible";
        match = { date: m.date, payee: m.payee };
      }
    }
    const looksLikeCardPayment = account.type === "credit_card" && r.amount > 0 && /payment|pymt|thank you|received/i.test(r.description);
    const kind: PreviewRow["kind"] = looksLikeCardPayment && payFrom ? "transfer" : r.amount < 0 ? "expense" : "income";
    const ruled = kind === "transfer" ? {} : applyRules(rules, { text: r.description, kind, amount: Math.abs(r.amount) });
    const history = kind === "transfer" ? undefined : knownPayee.get(normalizeText(ruled.payee ?? r.description));
    return {
      fingerprint: fps[i],
      date: r.date,
      description: r.description,
      amount: r.amount,
      status,
      match,
      kind,
      categoryId: ruled.categoryId ?? (history?.kind === kind ? history.categoryId : undefined),
      payee: (ruled.payee ?? r.description).slice(0, 80),
      otherAccountId: kind === "transfer" ? payFrom?.id : undefined,
    };
  });
  return { rows: out };
}

const commitSchema = z.object({
  accountId: z.string(),
  fileName: z.string().max(200),
  rows: z
    .array(
      z.object({
        fingerprint: z.string().max(800),
        date: z.string().refine(isIsoDate),
        description: z.string().max(500),
        amount: z.number().int().refine((n) => n !== 0),
        kind: z.enum(["expense", "income", "transfer"]),
        categoryId: z.string().optional(),
        payee: z.string().max(80),
        otherAccountId: z.string().optional(),
      }),
    )
    .max(MAX_ROWS),
});

export async function commitImportAction(
  data: z.input<typeof commitSchema>,
): Promise<{ ok?: boolean; created?: number; batchId?: string; error?: string; failed?: Array<{ date: string; description: string; reason: string }> }> {
  const settings = await requireOwner();
  const parsed = commitSchema.safeParse(data);
  if (!parsed.success) return { error: "Something in the rows doesn't look right. Please preview again." };
  const { accountId, fileName, rows } = parsed.data;
  const account = await getAccount(accountId);
  if (!account) return { error: "Choose the account this statement is for." };
  if (rows.length === 0) return { error: "Nothing selected to import." };

  // Re-check: another tab may have imported the same file in the meantime.
  const existing = await existingFingerprints(rows.map((r) => r.fingerprint));
  const batchId = await createBatch({ accountId, fileName: fileName || "Statement" });
  let created = 0;
  const failed: Array<{ date: string; description: string; reason: string }> = [];
  for (const r of rows) {
    if (existing.has(r.fingerprint)) continue;
    const abs = Math.abs(r.amount);
    const out = r.amount < 0;
    const payee = r.payee.trim() || r.description.slice(0, 80);
    const note = normalizeText(payee) !== normalizeText(r.description) ? r.description.slice(0, 280) : undefined;
    try {
      if (r.kind === "transfer") {
        if (!r.otherAccountId) throw new UserError("Choose the other account for this transfer.");
        const other = await getAccount(r.otherAccountId);
        if (!other || other.currency !== account.currency) throw new UserError("Transfers need an account in the same currency.");
        await createTransaction(
          { kind: "transfer", date: r.date, accountId: out ? accountId : r.otherAccountId, toAccountId: out ? r.otherAccountId : accountId, amount: abs, payee, note },
          settings,
          "import",
          { importBatchId: batchId, importFingerprint: r.fingerprint },
        );
      } else {
        await createTransaction(
          { kind: r.kind, date: r.date, accountId, amount: abs, categoryId: r.categoryId || undefined, payee, note },
          settings,
          "import",
          { importBatchId: batchId, importFingerprint: r.fingerprint },
        );
      }
      created++;
    } catch (e) {
      failed.push({ date: r.date, description: r.description, reason: e instanceof UserError ? e.message : "Couldn't add this row." });
    }
  }
  await setBatchCount(batchId, created);
  revalidatePath("/", "layout");
  return { ok: true, created, batchId, failed };
}

export async function undoImportAction(batchId: string): Promise<{ removed: number }> {
  await requireOwner();
  const removed = await undoBatch(batchId);
  revalidatePath("/", "layout");
  return { removed };
}

const mappingSchema = z.object({
  headerRow: z.number().int().min(0).max(100),
  dateCol: z.number().int().min(0).max(200),
  dateFormat: z.enum(["YMD", "DMY", "MDY"]),
  descCol: z.number().int().min(0).max(200),
  amountMode: z.enum(["single", "split"]),
  amountCol: z.number().int().min(0).max(200).optional(),
  debitCol: z.number().int().min(0).max(200).optional(),
  creditCol: z.number().int().min(0).max(200).optional(),
  invert: z.boolean(),
});

export async function saveTemplateAction(data: { name: string; signature: string; mapping: unknown; accountId?: string }): Promise<{ ok?: boolean; error?: string }> {
  await requireOwner();
  const name = String(data.name ?? "").trim().slice(0, 60);
  if (!name) return { error: "Give the template a name, e.g. your bank's." };
  const mapping = mappingSchema.safeParse(data.mapping);
  if (!mapping.success) return { error: "The column choices look incomplete." };
  await saveTemplate({ name, signature: String(data.signature ?? "").slice(0, 2000), mapping: mapping.data, accountId: data.accountId });
  revalidatePath("/import");
  return { ok: true };
}

export async function deleteTemplateAction(id: string) {
  await requireOwner();
  await deleteTemplate(id);
  revalidatePath("/import");
}
