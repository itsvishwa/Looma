"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, Delete, X } from "lucide-react";
import type { FormState } from "@/app/actions/auth";
import type { Category, Rule, TxKind } from "@/lib/domain/types";
import { applyRules } from "@/lib/domain/rules";
import { commonCategory, suggestPayees, type PayeeChoice } from "@/lib/domain/common-payees";
import { addDays, friendlyDate } from "@/lib/domain/dates";
import { currencyDecimals, formatMoney, parseAmount, toDecimalString } from "@/lib/money";
import { Button, FormError, Input, cn } from "./ui";
import { defaultAccountFor } from "@/lib/domain/defaults";
import { Term } from "./term";

export interface QAAccount {
  id: string;
  name: string;
  type: string;
  currency: string;
  color: string;
  balance: number;
}

export interface QAPayee {
  payee: string;
  kind: TxKind;
  categoryId?: string;
  accountId: string;
  amount: number;
}

export interface QAInitial {
  kind: "expense" | "income" | "transfer";
  amount: string;
  accountId: string;
  toAccountId?: string;
  toAmount?: string;
  categoryId?: string;
  payee?: string;
  note?: string;
  date: string;
}

type Kind = QAInitial["kind"];

const KIND_LABEL: Record<Kind, string> = { expense: "Expense", income: "Income", transfer: "Transfer" };

export function QuickAdd({
  action,
  accounts,
  categories,
  payees,
  lastByKind,
  today,
  initial,
  returnTo,
  editing,
  footer,
  rules = [],
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  accounts: QAAccount[];
  categories: Category[];
  payees: QAPayee[];
  lastByKind: Partial<Record<TxKind, string>>;
  today: string;
  initial: QAInitial;
  returnTo: string;
  editing?: boolean;
  footer?: React.ReactNode;
  /** Your rules: they suggest a category as you type the payee. */
  rules?: Rule[];
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [kind, setKind] = useState<Kind>(initial.kind);
  const [amount, setAmount] = useState(initial.amount);
  const [accountId, setAccountId] = useState(initial.accountId);
  const [toAccountId, setToAccountId] = useState(
    initial.toAccountId ??
      (initial.kind === "transfer"
        ? (accounts.find((a) => a.id !== initial.accountId && a.type !== "credit_card") ?? accounts.find((a) => a.id !== initial.accountId))?.id ?? ""
        : ""),
  );
  const [toAmount, setToAmount] = useState(initial.toAmount ?? "");
  const [categoryId, setCategoryId] = useState(initial.categoryId ?? "");
  const [payee, setPayee] = useState(initial.payee ?? "");
  // Once you pick a category yourself, rules stop suggesting one.
  const [catByRule, setCatByRule] = useState(false);
  const [payeeFocus, setPayeeFocus] = useState(false);
  // While a text field has the phone's own keyboard up, the number pad would only cover things.
  const [typingText, setTypingText] = useState(false);
  const [note, setNote] = useState(initial.note ?? "");
  const [date, setDate] = useState(initial.date);
  const [showDetails, setShowDetails] = useState(Boolean(initial.note) || initial.date !== today);
  const [touch, setTouch] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTouch(window.matchMedia("(pointer: coarse)").matches);
  }, []);

  // "Save & add another": reset the parts that change between entries.
  const [handled, setHandled] = useState<FormState | null>(null);
  if (state.ok && state !== handled) {
    setHandled(state);
    setAmount("");
    setToAmount("");
    setPayee("");
    setNote("");
    setCategoryId("");
    setCatByRule(false);
    setFlash(state.message ?? "Saved");
  }
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 2000);
    return () => clearTimeout(t);
  }, [flash]);

  const account = accounts.find((a) => a.id === accountId) ?? accounts[0];
  const toAccount = accounts.find((a) => a.id === toAccountId);
  const currency = account?.currency ?? "USD";
  const crossCurrency = kind === "transfer" && toAccount && toAccount.currency !== currency;
  const decimals = currencyDecimals(currency);
  const parsed = parseAmount(amount || "0", currency);
  const visibleCategories = categories.filter((c) => c.kind === (kind === "income" ? "income" : "expense"));

  const payeeChoices = useMemo(
    () => (payee.trim() || payeeFocus ? suggestPayees({ query: payee, past: payees.map((p) => p.payee), kind }) : []),
    [payee, payeeFocus, payees, kind],
  );

  /** As you type or pick a payee: your rules first, then a common payee's usual category. */
  function suggestCategory(text: string) {
    if (kind === "transfer" || (categoryId && !catByRule)) return;
    const hit = applyRules(rules, { text, kind, amount: parsed ?? undefined });
    let id = hit.categoryId && categories.some((c) => c.id === hit.categoryId) ? hit.categoryId : undefined;
    if (!id && kind === "expense") {
      const name = commonCategory(text);
      id = name ? categories.find((c) => c.kind === "expense" && c.name.toLowerCase() === name.toLowerCase())?.id : undefined;
    }
    if (id) {
      setCategoryId(id);
      setCatByRule(true);
    } else if (catByRule) {
      setCategoryId("");
      setCatByRule(false);
    }
  }

  function pickChoice(c: PayeeChoice) {
    const mine = c.past && payees.find((p) => p.payee === c.name);
    if (mine) return applyPayee(mine);
    setPayee(c.name);
    suggestCategory(c.name);
  }

  const recent = useMemo(() => payees.filter((p) => p.kind === kind).slice(0, 6), [payees, kind]);

  function applyPayee(p: QAPayee) {
    setPayee(p.payee);
    if (p.categoryId && categories.some((c) => c.id === p.categoryId)) {
      setCategoryId(p.categoryId);
      // Filled in for you, so it follows the payee if you change it.
      setCatByRule(true);
    }
    if (accounts.some((a) => a.id === p.accountId)) setAccountId(p.accountId);
    if (!amount) {
      const acc = accounts.find((a) => a.id === p.accountId);
      setAmount(toDecimalString(p.amount, acc?.currency ?? currency));
    }
  }

  function press(key: string) {
    setAmount((cur) => {
      if (key === "back") return cur.slice(0, -1);
      if (key === ".") {
        if (decimals === 0 || cur.includes(".")) return cur;
        return (cur || "0") + ".";
      }
      const [, frac = ""] = cur.split(".");
      if (cur.includes(".") && frac.length >= decimals) return cur;
      if (cur.replace(".", "").length >= 12) return cur;
      if (cur === "0") return key;
      return cur + key;
    });
  }

  function onAmountTyped(v: string) {
    const cleaned = v.replace(/[^\d.]/g, "");
    const [i, ...rest] = cleaned.split(".");
    const frac = rest.join("").slice(0, decimals);
    setAmount(rest.length && decimals > 0 ? `${i}.${frac}` : i);
  }

  function changeKind(k: Kind) {
    setKind(k);
    setCategoryId("");
    const from = editing ? accountId : defaultAccountFor(k, accounts, lastByKind, toAccountId);
    setAccountId(from);
    if (k === "transfer" && (!toAccountId || toAccountId === from)) {
      setToAccountId(accounts.find((a) => a.id !== from)?.id ?? "");
    }
  }

  const symbol = currencySymbol(currency);
  const displayAmount = (() => {
    if (!amount) return `${symbol}0`;
    const [i, f] = amount.split(".");
    const grouped = Number(i || "0").toLocaleString("en");
    return `${symbol}${grouped}${f !== undefined ? "." + f : ""}`;
  })();

  const canSave = Boolean(account) && (parsed ?? 0) > 0 && (kind !== "transfer" || (toAccountId && toAccountId !== accountId));

  if (accounts.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="font-medium">Add an account first</p>
        <p className="text-sm text-muted">Looma needs to know where money comes from and goes to.</p>
        <Link href="/accounts/new?welcome=1" className="text-accent underline">
          Add an account
        </Link>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      onFocusCapture={(e) => {
        const t = e.target as HTMLElement;
        if ((t instanceof HTMLInputElement && t.type === "text" && !t.readOnly) || t instanceof HTMLTextAreaElement) setTypingText(true);
      }}
      onBlurCapture={() => setTypingText(false)}
      className="flex min-h-[calc(100dvh-3rem)] flex-col md:min-h-0"
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="accountId" value={account?.id ?? ""} />
      <input type="hidden" name="toAccountId" value={kind === "transfer" ? toAccountId : ""} />
      <input type="hidden" name="categoryId" value={kind === "transfer" ? "" : categoryId} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="returnTo" value={returnTo} />

      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <Link href={returnTo} aria-label="Close" className="-ml-2 rounded-full p-2 text-muted hover:bg-surface-2 hover:text-ink">
          <X size={20} />
        </Link>
        <div role="tablist" aria-label="Type" className="flex rounded-full bg-surface-2 p-1">
          {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              disabled={accounts.length < 2 && k === "transfer"}
              onClick={() => changeKind(k)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm transition-all disabled:opacity-40",
                kind === k ? "bg-surface font-medium text-ink shadow-soft" : "text-muted",
              )}
            >
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <span className="w-8" />
      </div>

      {/* Amount */}
      <div className="flex flex-col items-center py-4">
        {touch ? (
          <>
            <input type="hidden" name="amount" value={amount} />
            <p
              aria-live="polite"
              className={cn(
                "text-center text-5xl font-semibold tracking-tight tabular-nums transition-colors",
                !amount && "text-muted/60",
                kind === "income" && amount && "text-positive",
              )}
            >
              {displayAmount}
            </p>
          </>
        ) : (
          <div className="flex items-baseline justify-center gap-1">
            <span className="text-3xl font-semibold text-muted">{symbol}</span>
            <input
              ref={amountRef}
              id="amount"
              name="amount"
              aria-label="Amount"
              data-keep-size
              value={amount}
              onChange={(e) => onAmountTyped(e.target.value)}
              inputMode="decimal"
              autoComplete="off"
              autoFocus={!editing}
              placeholder="0"
              size={Math.max(2, amount.length + 1)}
              className={cn(
                "min-w-0 bg-transparent text-center text-5xl font-semibold tracking-tight tabular-nums outline-none placeholder:text-muted/50",
                kind === "income" && amount && "text-positive",
              )}
            />
          </div>
        )}
        <p className="mt-1 text-sm text-muted">{currency}</p>
        {flash && <p className="fade-in mt-2 rounded-full bg-accent-soft px-3 py-1 text-sm text-positive">{flash}</p>}
      </div>

      <div className="flex flex-1 flex-col gap-5 pb-4">
        {/* Recent / repeat */}
        {!editing && !amount && recent.length > 0 && kind !== "transfer" && (
          <div>
            <p className="mb-2 px-1 text-xs font-medium text-muted">Recent</p>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {recent.map((p) => {
                const cat = categories.find((c) => c.id === p.categoryId);
                const acc = accounts.find((a) => a.id === p.accountId);
                return (
                  <button
                    key={p.payee}
                    type="button"
                    onClick={() => applyPayee(p)}
                    className="shrink-0 rounded-2xl border border-line bg-surface px-3 py-2 text-left text-sm transition-colors hover:bg-surface-2"
                  >
                    <span className="block font-medium">
                      {cat?.icon} {p.payee}
                    </span>
                    <span className="block text-xs text-muted">{acc ? formatMoney(p.amount, acc.currency) : ""}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Accounts */}
        <AccountPicker
          label={kind === "income" ? "Into" : "From"}
          accounts={accounts}
          value={account?.id ?? ""}
          onChange={(id) => {
            setAccountId(id);
            if (id === toAccountId) setToAccountId(accounts.find((a) => a.id !== id)?.id ?? "");
          }}
        />
        {kind === "transfer" && (
          <>
            <div className="-my-3 flex justify-center text-muted">
              <ArrowDown size={16} />
            </div>
            <AccountPicker
              label="To"
              accounts={accounts.filter((a) => a.id !== accountId)}
              value={toAccountId}
              onChange={setToAccountId}
            />
            {toAccount?.type === "credit_card" && (
              <p className="-mt-2 px-1 text-xs text-muted">
                Paying a card bill is a <Term id="transfer" />, not spending. The purchases were already counted when you used the card.
              </p>
            )}
            {crossCurrency && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="toAmount" className="px-1 text-sm font-medium">
                  {toAccount.name} received ({toAccount.currency})
                </label>
                <Input
                  id="toAmount"
                  name="toAmount"
                  inputMode="decimal"
                  value={toAmount}
                  onChange={(e) => setToAmount(e.target.value)}
                  placeholder="Leave empty to use today's rate"
                />
                <p className="px-1 text-xs text-muted">
                  Use the exact amount from your bank to capture the real <Term id="exchange-rate" />.
                </p>
              </div>
            )}
          </>
        )}

        {/* Categories */}
        {kind !== "transfer" && (
          <div>
            <p className="mb-2 px-1 text-xs font-medium text-muted">Category</p>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
              {visibleCategories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={categoryId === c.id}
                  onClick={() => {
                    setCategoryId(categoryId === c.id ? "" : c.id);
                    setCatByRule(false);
                  }}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-2xl border px-1 py-2.5 text-center transition-colors",
                    categoryId === c.id ? "border-accent bg-accent-soft" : "border-transparent bg-surface hover:bg-surface-2",
                  )}
                >
                  <span className="text-xl leading-none">{c.icon}</span>
                  <span className="line-clamp-1 text-[11px] leading-tight text-ink/80">{c.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Payee */}
        <div className="relative">
          <label htmlFor="payee" className="mb-1.5 block px-1 text-xs font-medium text-muted">
            {kind === "income" ? "From whom (optional)" : kind === "transfer" ? "Label (optional)" : "Where / who (optional)"}
          </label>
          <Input
            id="payee"
            name="payee"
            value={payee}
            onChange={(e) => {
              setPayee(e.target.value);
              suggestCategory(e.target.value);
            }}
            onFocus={() => setPayeeFocus(true)}
            onBlur={() => setPayeeFocus(false)}
            placeholder={kind === "income" ? "e.g. Employer" : kind === "transfer" ? "e.g. Card bill" : "e.g. Keells, Uber"}
            autoComplete="off"
            maxLength={80}
          />
          {payeeChoices.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2" aria-label="Suggestions">
              {payeeChoices.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  // Keep focus in the field, so the list doesn't vanish before the tap lands.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pickChoice(c)}
                  className="rounded-full bg-surface-2 px-3 py-1 text-sm transition-colors hover:bg-line"
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Date + note */}
        <div className="flex flex-wrap items-center gap-2">
          {[today, addDays(today, -1)].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDate(d)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-sm transition-colors",
                date === d ? "bg-ink text-bg" : "bg-surface-2 text-ink/80 hover:bg-line",
              )}
            >
              {friendlyDate(d, today)}
            </button>
          ))}
          <label
            className={cn(
              "relative rounded-full px-3.5 py-1.5 text-sm transition-colors",
              date !== today && date !== addDays(today, -1) ? "bg-ink text-bg" : "bg-surface-2 text-ink/80 hover:bg-line",
            )}
          >
            {date !== today && date !== addDays(today, -1) ? friendlyDate(date, today) : "Other date"}
            <input
              type="date"
              value={date}
              max={addDays(today, 366)}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
              aria-label="Pick a date"
            />
          </label>
          {!showDetails && (
            <button type="button" onClick={() => setShowDetails(true)} className="tap-area ml-auto text-sm text-muted hover:text-ink">
              + Note
            </button>
          )}
        </div>
        {showDetails && (
          <Input name="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" maxLength={280} />
        )}
        {!showDetails && <input type="hidden" name="note" value={note} />}

        <FormError message={state.error} />
        {footer}
      </div>

      {/* Keypad + save (touch) / buttons (desktop) */}
      <div
        className={cn(touch ? "sticky bottom-0 -mx-4 bg-bg/95 px-4 pt-2 backdrop-blur-md sm:-mx-6 sm:px-6" : "pt-2")}
        style={{ paddingBottom: "max(env(safe-area-inset-bottom), 12px)" }}
      >
        {touch && !typingText && (
          <div className="mb-2 grid grid-cols-3 gap-1.5">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", decimals > 0 ? "." : "", "0", "back"].map((k, i) =>
              k === "" ? (
                <span key={i} />
              ) : (
                <button
                  key={k}
                  type="button"
                  onClick={() => press(k)}
                  aria-label={k === "back" ? "Delete digit" : k}
                  className="flex h-12 items-center justify-center rounded-2xl text-xl font-medium active:bg-surface-2"
                >
                  {k === "back" ? <Delete size={22} strokeWidth={1.7} /> : k}
                </button>
              ),
            )}
          </div>
        )}
        <div className="flex gap-2">
          {!editing && (
            <Button type="submit" name="then" value="again" variant="soft" disabled={!canSave || pending} className="flex-1">
              Save + next
            </Button>
          )}
          <Button type="submit" name="then" value="done" disabled={!canSave || pending} className="flex-[2]">
            {pending ? "Saving…" : editing ? "Save changes" : "Save"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function currencySymbol(currency: string): string {
  try {
    return (
      new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "narrowSymbol" })
        .formatToParts(0)
        .find((p) => p.type === "currency")?.value ?? currency
    );
  } catch {
    return currency;
  }
}

function AccountPicker({
  label,
  accounts,
  value,
  onChange,
}: {
  label: string;
  accounts: QAAccount[];
  value: string;
  onChange: (id: string) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && chip) row.scrollTo({ left: chip.offsetLeft - row.clientWidth / 2 + chip.clientWidth / 2, behavior: "smooth" });
  }, [value]);
  return (
    <div>
      <p className="mb-2 px-1 text-xs font-medium text-muted">{label}</p>
      <div ref={rowRef} className="relative -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {accounts.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-pressed={value === a.id}
            onClick={() => onChange(a.id)}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm transition-colors",
              value === a.id ? "border-accent bg-accent-soft font-medium" : "border-line bg-surface hover:bg-surface-2",
            )}
          >
            <span className="size-2.5 rounded-full" style={{ background: a.color }} />
            {a.name}
          </button>
        ))}
      </div>
    </div>
  );
}
