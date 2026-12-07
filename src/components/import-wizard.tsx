"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, Check, FileSpreadsheet, RotateCcw, Upload } from "lucide-react";
import { commitImportAction, previewImportAction, saveTemplateAction, type PreviewRow } from "@/app/actions/import";
import { findHeaderRow, guessMapping, headerSignature, mapRows, parseCsv, type Grid } from "@/lib/domain/import";
import type { Category, ImportMapping, ImportTemplate } from "@/lib/domain/types";
import { formatDate } from "@/lib/domain/dates";
import { formatMoney } from "@/lib/money";
import { Button, Card, FormError, Input, Notice, SectionTitle, cn } from "./ui";
import { Picker } from "./picker";
import { Term } from "./term";

export interface IWAccount {
  id: string;
  name: string;
  currency: string;
  type: string;
}

type Step = "file" | "map" | "review" | "done";

interface ReviewRow extends PreviewRow {
  include: boolean;
}

function cellText(v: unknown): string {
  if (v instanceof Date) {
    // SheetJS gives local-time dates for date cells.
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  }
  return v === null || v === undefined ? "" : String(v).trim();
}

async function readFile(file: File): Promise<{ sheets: Record<string, Grid> }> {
  if (/\.(csv|txt)$/i.test(file.name) || file.type === "text/csv") {
    return { sheets: { [file.name]: parseCsv(await file.text()) } };
  }
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  const sheets: Record<string, Grid> = {};
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: "", blankrows: false });
    sheets[name] = rows.map((r) => r.map(cellText));
  }
  return { sheets };
}

const colLabel = (header: string[], i: number) => `${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ""} · ${header[i] || "(no title)"}`;

export function ImportWizard({
  accounts,
  categories,
  templates,
  defaultAccountId,
}: {
  accounts: IWAccount[];
  categories: Category[];
  templates: ImportTemplate[];
  defaultAccountId?: string;
}) {
  const [step, setStep] = useState<Step>("file");
  const [accountId, setAccountId] = useState(defaultAccountId ?? "");
  const [fileName, setFileName] = useState("");
  const [sheets, setSheets] = useState<Record<string, Grid>>({});
  const [sheetName, setSheetName] = useState("");
  const [mapping, setMapping] = useState<ImportMapping | null>(null);
  const [template, setTemplate] = useState<ImportTemplate | null>(null);
  const [saveAs, setSaveAs] = useState("");
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; batchId: string; failed: Array<{ date: string; description: string; reason: string }> } | null>(null);
  const [pending, start] = useTransition();
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const account = accounts.find((a) => a.id === accountId);
  const grid = useMemo(() => sheets[sheetName] ?? [], [sheets, sheetName]);
  const header = mapping ? (grid[mapping.headerRow] ?? []).map((c) => String(c)) : [];
  const parsed = useMemo(() => (mapping && account ? mapRows(grid, mapping, account.currency) : []), [grid, mapping, account]);
  const good = parsed.filter((r) => !r.error);
  const bad = parsed.filter((r) => r.error);

  function setupMapping(g: Grid, accId: string) {
    const sig = headerSignature(g[findHeaderRow(g)] ?? []);
    const t = templates.find((x) => x.signature === sig) ?? null;
    setTemplate(t);
    if (t) {
      setMapping(t.mapping);
      if (t.accountId && !accId && accounts.some((a) => a.id === t.accountId)) setAccountId(t.accountId);
      return;
    }
    const m = guessMapping(g);
    // Card statements usually list purchases as positive numbers: flip them so spending is negative.
    const acc = accounts.find((a) => a.id === accId);
    if (acc?.type === "credit_card" && m.amountMode === "single") {
      const sample = mapRows(g, m, acc.currency).filter((r) => r.amount !== null);
      if (sample.length && sample.filter((r) => r.amount! > 0).length / sample.length > 0.6) m.invert = true;
    }
    setMapping(m);
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.size > 10 * 1024 * 1024) return setError("That file is over 10 MB. Try exporting a shorter date range.");
    try {
      const { sheets } = await readFile(file);
      const names = Object.keys(sheets).filter((n) => sheets[n].length > 0);
      if (names.length === 0) return setError("That file looks empty.");
      setFileName(file.name);
      setSheets(sheets);
      setSheetName(names[0]);
      setupMapping(sheets[names[0]], accountId);
      setStep("map");
    } catch {
      setError("Couldn't read that file. Looma reads CSV and Excel (.xlsx, .xls) files. For PDFs, export CSV from your bank's website instead.");
    }
  }

  function update(patch: Partial<ImportMapping>) {
    setMapping((m) => (m ? { ...m, ...patch } : m));
    setTemplate(null);
  }

  function preview() {
    if (!account || !mapping) return;
    setError(null);
    start(async () => {
      if (saveAs.trim()) {
        const res = await saveTemplateAction({ name: saveAs.trim(), signature: headerSignature(header), mapping, accountId });
        if (res.error) return setError(res.error);
      }
      const res = await previewImportAction(
        account.id,
        good.map((r) => ({ date: r.date!, description: r.description, amount: r.amount! })),
      );
      if (res.error || !res.rows) return setError(res.error ?? "Couldn't preview.");
      setRows(res.rows.map((r) => ({ ...r, include: r.status === "new" })));
      setStep("review");
    });
  }

  function commit() {
    if (!account) return;
    const chosen = rows.filter((r) => r.include && r.status !== "duplicate");
    setError(null);
    start(async () => {
      const res = await commitImportAction({
        accountId: account.id,
        fileName,
        rows: chosen.map(({ fingerprint, date, description, amount, kind, categoryId, payee, otherAccountId }) => ({
          fingerprint,
          date,
          description,
          amount,
          kind,
          categoryId: kind === "transfer" ? undefined : categoryId || undefined,
          payee,
          otherAccountId: kind === "transfer" ? otherAccountId : undefined,
        })),
      });
      if (res.error || !res.batchId) return setError(res.error ?? "Couldn't import.");
      setResult({ created: res.created ?? 0, batchId: res.batchId, failed: res.failed ?? [] });
      setStep("done");
    });
  }

  function reset() {
    setStep("file");
    setSheets({});
    setMapping(null);
    setRows([]);
    setResult(null);
    setSaveAs("");
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  const patchRow = (i: number, patch: Partial<ReviewRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const selected = rows.filter((r) => r.include && r.status !== "duplicate");
  const sum = selected.reduce((s, r) => s + r.amount, 0);

  // ——— 1. File ———
  if (step === "file") {
    return (
      <div className="flex flex-col gap-5">
        <Card className="flex flex-col gap-4">
          <div>
            <p className="mb-1.5 px-1 text-sm font-medium">Which account is this statement for?</p>
            <Picker
              value={accountId}
              onChange={setAccountId}
              placeholder="Choose an account"
              aria-label="Account"
              options={accounts.map((a) => ({ value: a.id, label: a.name, hint: a.currency }))}
            />
          </div>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (accountId) onFile(e.dataTransfer.files[0]);
            }}
            className={cn(
              "flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors",
              !accountId ? "cursor-not-allowed border-line opacity-60" : dragging ? "cursor-pointer border-accent bg-accent-soft" : "cursor-pointer border-line hover:bg-surface-2",
            )}
          >
            <Upload size={22} className="text-muted" />
            <span className="font-medium">{accountId ? "Drop your statement here, or tap to choose" : "Choose an account first"}</span>
            <span className="text-sm text-muted">CSV or Excel (.xlsx, .xls), exported from your bank</span>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              disabled={!accountId}
              onChange={(e) => onFile(e.target.files?.[0])}
            />
          </label>
          <p className="text-xs text-muted">The file is read on this device. Only the rows you choose to add are saved, to your own database.</p>
        </Card>
        <FormError message={error} />
      </div>
    );
  }

  // ——— 2. Columns ———
  if (step === "map" && mapping && account) {
    const colOptions = header.map((_, i) => ({ value: String(i), label: colLabel(header, i) }));
    const sheetNames = Object.keys(sheets).filter((n) => sheets[n].length > 0);
    return (
      <div className="flex flex-col gap-5">
        <Card className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <FileSpreadsheet size={20} className="shrink-0 text-accent" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{fileName}</p>
              <p className="text-sm text-muted">
                Into {account.name} · {parsed.length} rows found
              </p>
            </div>
            <button type="button" onClick={reset} className="text-sm text-muted hover:text-ink">
              Change
            </button>
          </div>
          {template && (
            <Notice>
              Recognised your <strong>{template.name}</strong> template, so the columns are already set.
            </Notice>
          )}
          {sheetNames.length > 1 && (
            <Picker
              value={sheetName}
              onChange={(n) => {
                setSheetName(n);
                setupMapping(sheets[n], accountId);
              }}
              aria-label="Sheet"
              size="sm"
              options={sheetNames.map((n) => ({ value: n, label: `Sheet: ${n}` }))}
            />
          )}
        </Card>

        <section>
          <SectionTitle>Which column is which?</SectionTitle>
          <Card className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Labeled label="Titles are on row">
                <Input
                  type="number"
                  min={1}
                  max={Math.min(grid.length, 100)}
                  value={mapping.headerRow + 1}
                  onChange={(e) => update({ headerRow: Math.max(0, Number(e.target.value) - 1) })}
                  className="h-10 text-sm"
                />
              </Labeled>
              <Labeled label="Date">
                <div className="grid grid-cols-[1fr_7rem] gap-2">
                  <Picker size="sm" value={String(mapping.dateCol)} onChange={(v) => update({ dateCol: Number(v) })} options={colOptions} aria-label="Date column" />
                  <Picker
                    size="sm"
                    value={mapping.dateFormat}
                    onChange={(v) => update({ dateFormat: v as ImportMapping["dateFormat"] })}
                    aria-label="Date order"
                    options={[
                      { value: "DMY", label: "Day first" },
                      { value: "MDY", label: "Month first" },
                      { value: "YMD", label: "Year first" },
                    ]}
                  />
                </div>
              </Labeled>
              <Labeled label="Description">
                <Picker size="sm" value={String(mapping.descCol)} onChange={(v) => update({ descCol: Number(v) })} options={colOptions} aria-label="Description column" />
              </Labeled>
              <Labeled label="Amounts are in">
                <Picker
                  size="sm"
                  value={mapping.amountMode}
                  onChange={(v) =>
                    update(
                      v === "single"
                        ? { amountMode: "single", amountCol: mapping.amountCol ?? mapping.debitCol ?? 0 }
                        : { amountMode: "split", debitCol: mapping.debitCol ?? mapping.amountCol ?? 0, creditCol: mapping.creditCol ?? mapping.amountCol ?? 0 },
                    )
                  }
                  aria-label="Amount layout"
                  options={[
                    { value: "single", label: "One column (+/−)" },
                    { value: "split", label: "Two columns (out / in)" },
                  ]}
                />
              </Labeled>
              {mapping.amountMode === "single" ? (
                <Labeled label="Amount">
                  <Picker size="sm" value={String(mapping.amountCol ?? 0)} onChange={(v) => update({ amountCol: Number(v) })} options={colOptions} aria-label="Amount column" />
                </Labeled>
              ) : (
                <>
                  <Labeled label="Money out (debit)">
                    <Picker size="sm" value={String(mapping.debitCol ?? 0)} onChange={(v) => update({ debitCol: Number(v) })} options={colOptions} aria-label="Money out column" />
                  </Labeled>
                  <Labeled label="Money in (credit)">
                    <Picker size="sm" value={String(mapping.creditCol ?? 0)} onChange={(v) => update({ creditCol: Number(v) })} options={colOptions} aria-label="Money in column" />
                  </Labeled>
                </>
              )}
            </div>
            <label className="flex items-start gap-3 px-1 text-sm">
              <input type="checkbox" checked={mapping.invert} onChange={(e) => update({ invert: e.target.checked })} className="mt-0.5 size-4 accent-[var(--accent)]" />
              <span>
                Spending shows as positive numbers
                <span className="block text-xs text-muted">Common on credit card statements. Check the preview: spending should show with a minus.</span>
              </span>
            </label>
          </Card>
        </section>

        <section>
          <SectionTitle>Preview</SectionTitle>
          <Card className="p-2">
            {good.length === 0 ? (
              <p className="p-3 text-sm text-muted">No rows with a readable date and amount yet. Try another column or date order.</p>
            ) : (
              <ul className="divide-y divide-line">
                {good.slice(0, 6).map((r) => (
                  <li key={r.line} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <span className="w-16 shrink-0 text-muted">{formatDate(r.date!)}</span>
                    <span className="min-w-0 flex-1 truncate">{r.description || <span className="text-muted">(no description)</span>}</span>
                    <span className={cn("shrink-0 tabular-nums", r.amount! > 0 && "text-positive")}>{formatMoney(r.amount!, account.currency, { signed: true })}</span>
                  </li>
                ))}
              </ul>
            )}
            {good.length > 6 && <p className="px-3 pb-2 pt-1 text-xs text-muted">…and {good.length - 6} more</p>}
          </Card>
          {bad.length > 0 && (
            <details className="mt-2 px-1 text-sm text-muted">
              <summary>
                {bad.length} row{bad.length === 1 ? "" : "s"} can&apos;t be read and will be left out
              </summary>
              <ul className="mt-2 flex flex-col gap-1 text-xs">
                {bad.slice(0, 20).map((r) => (
                  <li key={r.line}>
                    Row {r.line}: {r.error}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        {!template && (
          <Card className="flex flex-col gap-2">
            <label htmlFor="tplName" className="px-1 text-sm font-medium">
              Remember these columns for next time (optional)
            </label>
            <Input id="tplName" value={saveAs} onChange={(e) => setSaveAs(e.target.value)} placeholder={`e.g. ${account.name} statement`} maxLength={60} />
            <p className="px-1 text-xs text-muted">Next time you import a file from this bank, Looma will recognise it.</p>
          </Card>
        )}

        <FormError message={error} />
        <Button onClick={preview} disabled={pending || good.length === 0}>
          {pending ? "Checking…" : `Check ${good.length} transaction${good.length === 1 ? "" : "s"}`}
        </Button>
      </div>
    );
  }

  // ——— 3. Review ———
  if (step === "review" && account) {
    const counts = {
      duplicate: rows.filter((r) => r.status === "duplicate").length,
      possible: rows.filter((r) => r.status === "possible").length,
    };
    const transferTargets = accounts.filter((a) => a.id !== account.id && a.currency === account.currency);
    return (
      <div className="flex flex-col gap-5">
        {(counts.duplicate > 0 || counts.possible > 0) && (
          <Notice>
            {counts.duplicate > 0 && (
              <>
                {counts.duplicate} already imported before, so they&apos;re left out.{" "}
              </>
            )}
            {counts.possible > 0 && (
              <>
                {counts.possible} look like ones you already added by hand: they&apos;re unticked, so tick any that are really new.
              </>
            )}
          </Notice>
        )}
        <Card className="p-2">
          <div className="flex items-center justify-between px-3 py-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-[var(--accent)]"
                disabled={counts.duplicate === rows.length}
                checked={counts.duplicate < rows.length && rows.filter((r) => r.status !== "duplicate").every((r) => r.include)}
                onChange={(e) => setRows((rs) => rs.map((r) => (r.status === "duplicate" ? r : { ...r, include: e.target.checked })))}
              />
              Select all
            </label>
            <span className="text-muted">{counts.duplicate === rows.length ? "Nothing new in this file" : `${selected.length} selected`}</span>
          </div>
          <ul className="divide-y divide-line">
            {rows.map((r, i) => {
              const cats = categories.filter((c) => c.kind === (r.kind === "income" ? "income" : "expense"));
              const dup = r.status === "duplicate";
              return (
                <li key={r.fingerprint} className={cn("flex gap-3 px-3 py-3", (!r.include || dup) && "opacity-55")}>
                  <input
                    type="checkbox"
                    aria-label={`Include ${r.description}`}
                    className="mt-3 size-4 shrink-0 accent-[var(--accent)]"
                    checked={r.include && !dup}
                    disabled={dup}
                    onChange={(e) => patchRow(i, { include: e.target.checked })}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-xs text-muted">
                        {formatDate(r.date, { day: "numeric", month: "short", year: "numeric" })} · {r.description}
                      </span>
                      <span className={cn("shrink-0 text-sm font-medium tabular-nums", r.amount > 0 && "text-positive")}>
                        {formatMoney(r.amount, account.currency, { signed: true })}
                      </span>
                    </div>
                    {dup ? (
                      <p className="text-xs text-muted">Already imported</p>
                    ) : (
                      <>
                        {r.status === "possible" && r.match && (
                          <p className="flex items-center gap-1.5 text-xs text-warn">
                            <AlertCircle size={13} /> Looks like {r.match.payee ? `“${r.match.payee}”` : "an entry"} on {formatDate(r.match.date)} you already have
                          </p>
                        )}
                        <div className="grid gap-2 sm:grid-cols-[1fr_9rem_11rem]">
                          <Input value={r.payee} onChange={(e) => patchRow(i, { payee: e.target.value })} aria-label="Payee" maxLength={80} className="h-10 text-sm" />
                          <Picker
                            size="sm"
                            value={r.kind}
                            onChange={(v) => patchRow(i, { kind: v as ReviewRow["kind"], categoryId: undefined, otherAccountId: v === "transfer" ? (r.otherAccountId ?? transferTargets[0]?.id) : undefined })}
                            aria-label="Type"
                            options={[
                              { value: r.amount < 0 ? "expense" : "income", label: r.amount < 0 ? "Expense" : "Income" },
                              ...(transferTargets.length ? [{ value: "transfer", label: r.amount < 0 ? "Transfer out" : "Transfer in" }] : []),
                            ]}
                          />
                          {r.kind === "transfer" ? (
                            <Picker
                              size="sm"
                              value={r.otherAccountId ?? ""}
                              onChange={(v) => patchRow(i, { otherAccountId: v })}
                              aria-label={r.amount < 0 ? "To account" : "From account"}
                              placeholder={r.amount < 0 ? "To…" : "From…"}
                              options={transferTargets.map((a) => ({ value: a.id, label: `${r.amount < 0 ? "To" : "From"} ${a.name}` }))}
                            />
                          ) : (
                            <Picker
                              size="sm"
                              value={r.categoryId ?? ""}
                              onChange={(v) => patchRow(i, { categoryId: v || undefined })}
                              aria-label="Category"
                              placeholder="Category"
                              searchPlaceholder="Search categories"
                              options={[{ value: "", label: "No category" }, ...cats.map((c) => ({ value: c.id, label: c.name, icon: c.icon }))]}
                            />
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
        <p className="px-1 text-sm text-muted">
          Net change to {account.name}: <span className="font-medium text-ink">{formatMoney(sum, account.currency, { signed: true })}</span>. Tip: set up{" "}
          <Link href="/settings/rules" className="underline">
            rules
          </Link>{" "}
          so categories fill themselves in next time.
        </p>
        <FormError message={error} />
        <div className="flex flex-wrap gap-2">
          <Button onClick={commit} disabled={pending || selected.length === 0}>
            {pending ? "Adding…" : `Add ${selected.length} transaction${selected.length === 1 ? "" : "s"}`}
          </Button>
          <Button variant="ghost" onClick={() => setStep("map")} disabled={pending}>
            Back
          </Button>
        </div>
      </div>
    );
  }

  // ——— 4. Done ———
  if (step === "done" && result && account) {
    return (
      <Card className="flex flex-col items-center gap-3 py-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Check size={24} />
        </span>
        <p className="text-lg font-semibold">
          Added {result.created} transaction{result.created === 1 ? "" : "s"} to {account.name}
        </p>
        {result.failed.length > 0 && (
          <p className="max-w-md text-sm text-negative">
            {result.failed.length} couldn&apos;t be added: {result.failed[0].reason}
          </p>
        )}
        <p className="max-w-sm text-sm text-muted">
          Check the balance matches your bank. If something looks off, you can <Term id="reconcile" /> or undo this whole import below.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Link href={`/transactions?batch=${result.batchId}`} className="inline-flex h-10 items-center rounded-full bg-accent px-4 text-sm font-medium text-accent-ink">
            See them
          </Link>
          <Button variant="soft" onClick={reset} className="h-10 text-sm">
            <RotateCcw size={15} /> Import another
          </Button>
        </div>
      </Card>
    );
  }

  return null;
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="px-1 text-xs font-medium text-muted">{label}</span>
      {children}
    </div>
  );
}
