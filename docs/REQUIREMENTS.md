# Looma — Requirements (v1.0, agreed 2026-12-07)

> **Looma**: soft, minimalist, and calming rather than stressful. A self-hosted, open-source personal finance app that replaces a hand-maintained Excel sheet
> with fast entry and a clear picture of where your money is.

## 1. Goals

- **Fast entry**: logging a transaction takes about 3 taps or 5 seconds on a phone.
- **One glance**: the home screen answers "how much do I have, what do I owe, what's due soon, how is this month going".
- **Private by design**: each person deploys their own copy against their own MongoDB Atlas cluster. No shared server, no telemetry.
- **Free to run**: Vercel free tier + Atlas M0 (512 MB, years of personal data).

### Non-goals (for now)
- Multi-user / household sharing inside one deployment.
- Direct bank connections (Plaid-style APIs).
- Investment portfolio tracking (stocks or unit trusts priced by market). *Could become a later phase.*
- Tax reports.

## 2. Users & deployment model

- **One deployment = one owner.** Open-source repo with a "Deploy to Vercel" button.
- Setup wizard on first run: connect check → create owner password → pick base currency → create first accounts.
- Auth: password (argon2/bcrypt hash stored in DB) + optional passkey (WebAuthn). HTTP-only session cookie. Rate-limited login.
- Config through env vars: `MONGODB_URI`, `SESSION_SECRET`, optional `AI_API_KEY`.
- Installable as a **PWA** on phone and desktop.

## 3. Design direction
- **Calm, not stressful.** Soft neutral palette with muted accents. Generous whitespace, rounded shapes, gentle motion.
- No alarming red walls. Overspend and dues are shown with calm, clear cues (soft amber/rose), never shouting.
- Minimal by default: show the few numbers that matter and reveal detail on tap.
- Friendly, plain-language copy ("You have 12 days until your card is due" rather than "PAYMENT DUE").
- Light and dark themes, both soft.
- **Built-in explanations for every financial term.** Wherever a technical word appears (APR, utilization, minimum due, statement balance, EMI, principal, amortization, accrued interest, maturity, net worth, FX rate, liability, rollover…), show a small **(?)** next to it. Tapping or hovering opens a short popover that explains it in the simplest English, preferably with a tiny example using the user's own numbers.
  - Example: *Utilization (?)*: "How much of your card limit you've used. You've used 45,000 of 100,000, so 45%. Keeping it under 30% is healthy."
  - All definitions live in one glossary file (`glossary.ts`) so they stay consistent and contributors can improve or translate them. A `<Term id="apr">` component renders the word together with its (?).
  - The glossary is also browsable as a page in Settings → "Money words explained".

## 3b. Tech stack

| Layer | Choice |
|---|---|
| App | Next.js (App Router) + TypeScript |
| UI | Tailwind CSS + shadcn/ui, light/dark mode, mobile-first |
| DB | MongoDB Atlas (official driver + zod schemas, or Mongoose) |
| Charts | Recharts |
| Validation | zod (shared between client and server) |
| Tests | Vitest (finance maths is unit-tested heavily), Playwright for key flows |
| Hosting | Vercel free tier (any Node host works) |

**Money representation:** amounts are stored as integer minor units (cents) plus an ISO currency code, never floats.

## 4. Domain model

### 4.1 Accounts
Common fields: name, type, currency, opening balance, opening date, color/icon, institution, archived, include-in-net-worth.

| Type | Extra fields | Notes |
|---|---|---|
| `bank` (savings/current) | — | |
| `cash` / wallet | — | |
| `credit_card` | credit limit, statement day, due day, APR, min-payment rule (% + floor) | Balance is a liability |
| `loan` | principal, annual rate, tenure, start date, EMI (computed or entered), rate type (reducing / flat) | Generates amortization schedule |
| `fixed_deposit` | principal, rate, compounding (monthly/quarterly/at maturity), start, maturity, payout account, auto-renew | Accrues interest, maturity reminder |

### 4.2 Transactions
- Kinds: **expense**, **income**, **transfer** (account → account, including card payments, FD placement and loan EMI).
- Fields: date, amount, account, category, payee, note, tags (later), person (optional), attachments (later), source (`manual` / `import` / `recurring`), import fingerprint.
- **Cross-currency transfer**: stores both legs' amounts, and the implied rate is kept.
- **Loan EMI payment**: a transfer split into principal (reduces the loan) and interest (an expense, category "Interest").
- **Card payment**: a transfer bank → card. It is not counted as spending, because the purchases were already counted.
- **Split transaction** (one payment across several categories): later phase.

### 4.3 People (lent / borrowed)
- Contact list. A transaction can be marked "lent to X" / "borrowed from X" / "paid on behalf of X".
- Per-person running balance plus a settle-up action.

### 4.4 Categories & rules
- Preset category tree (Food → Groceries / Dining, Transport, Bills, …), fully editable.
- Rules: `payee/description contains|regex|amount range → category, payee rename, tags`. Applied to quick-add suggestions and imports.

### 4.5 Recurring
- Schedule: monthly on day N / weekly / yearly / every N days. Can end after N occurrences or on a date.
- Mode per rule: **auto-post** (salary, subscriptions) or **remind and confirm** (variable bills).
- Examples: salary, rent, Netflix, loan EMI (generated from the loan), FD interest payout.

### 4.6 Budgets & goals
- Monthly budget per category, in base currency. Optional rollover. Progress bars plus an 80% / 100% warning.
- Savings goals: target amount, target date, linked account(s) or manual contributions. Shows the "required per month" figure.

### 4.7 Multi-currency
- One **base currency** (chosen at setup) for totals, net worth and budgets.
- Each account has its own currency, and transactions are in the account's currency.
- FX rates are fetched daily from a free API (e.g. open.er-api.com) and cached in the DB. Manual override per day.
- Historical totals use the rate of that date.

## 5. Features & screens

### 5.1 Dashboard (home)
- Net worth (assets − liabilities) with change vs. last month.
- Cash available (bank + cash) and total card debt.
- **Upcoming in 30 days**: card dues (amount + date), EMIs, recurring bills, FD maturities.
- This month: spent vs. budget, top categories.
- Floating **"+"** button → quick-add.

### 5.2 Quick-add
- Big amount keypad first, then account (defaults to last used), then category (suggested from the payee or rules), then save.
- Expense / income / transfer toggle. Optional fields collapsed: date, note, person, payee.
- "Repeat last" and recent-payee chips.

### 5.3 Accounts
- Grouped list (Bank, Cash, Cards, Loans, FDs) with balances in native and base currency.
- Account detail: balance chart, transaction list, reconcile ("bank says X" → creates an adjustment).
- **Card detail**: current statement balance, unbilled amount, due date, minimum due, utilization %, estimated interest if only the minimum is paid.
- **Loan detail**: amortization table, principal remaining, interest paid to date, payoff date, "what if I prepay X".
- **FD detail**: accrued interest to date, maturity value, days to maturity.

### 5.4 Transactions
- Search and filter (date, account, category, payee, amount, person). Edit, delete, bulk re-categorize.

### 5.5 Import
- Upload CSV / Excel / PDF → pick a bank template (or map columns once and save as a template) → preview → de-duplicate (date + amount + description fingerprint, matched against existing entries) → apply rules → review → commit.
- PDF: built-in per-bank parsers (a community-contributed plugin folder). Fallback: **opt-in** AI extraction with the user's own API key. All extracted rows are reviewed before saving.

### 5.6 Planning
- Budgets screen, Goals screen.
- **Cash-flow forecast**: projected balance per account for the next 30/60/90 days from recurring items, card dues and EMIs. Flags dates when the balance goes negative.
- **Reports**: net worth over time (monthly snapshots), spend by category per month, income vs. expense.

### 5.7 People
- List with "owes you / you owe" balances, history per person, settle up.

### 5.8 Settings & data
- Base currency, categories, rules, recurring, bank import templates, theme.
- **Export everything** (JSON + CSV) and **import backup** with one click, so there's no lock-in.

## 6. Notifications (reminders)
- v1: in-app "Upcoming" list on the dashboard only.
- Later: web push (PWA) and/or email digest.

## 7. Phasing

| Phase | Scope |
|---|---|
| **1 — Core (usable daily)** | Setup wizard, auth, accounts (bank/cash/card), quick-add, transfers, transactions list, categories, multi-currency + FX, dashboard v1, export, PWA |
| **2 — Automation** | Recurring, rules, CSV/Excel import + templates, budgets, card statement cycle and dues |
| **3 — Full picture** | Loans + amortization, FDs, people (lent/borrowed), goals, cash-flow forecast, net-worth history |
| **4 — Inbox** | PDF statement import (parsers + opt-in AI), push reminders |
| **Later** | Split transactions, tags, attachments (receipt photos), offline quick-add queue, investments |

## 8. Decisions log
- Spending is counted when you swipe the card. Card payments, FD placements and EMI principal are transfers. EMI interest is an expense.
- No Excel history migration: start fresh with opening balances.
- Offline quick-add is deferred (later phase).
- Base currency is chosen in the setup wizard.
- Product name: **Looma**.
- Phase 1 built (2026-12-07). Deviations from the original plan:
  - UI uses a small hand-written component set instead of shadcn/ui, for a calmer custom look with fewer dependencies.
  - Passkey login is deferred to a later phase. Password login, throttling and "sign out other devices" are in.
  - Optional `SETUP_CODE` env var protects a fresh deployment's first-run setup.
  - Base currency is fixed after setup, because transactions store their base-currency value at the time of entry.
- Phase 2 built and released as **v2.0.0** (2026-12-07). Decisions:
  - **Recurring** items are processed when the app is opened (no cron or background worker), so self-hosting stays one process. Each occurrence is claimed atomically, and a unique index on (item, date) means two open tabs can never post the same one twice. Missed dates are caught up on the next visit.
  - Recurring items have two modes: *add automatically* and *ask me first* (waits on Home and Plan, with an editable amount, or skip). Creating one with a past start date adds the past dates only if you tick "also add the ones until today".
  - If an automatic item can't be posted (e.g. its account was deleted), it pauses with a visible reason rather than silently dropping the occurrence.
  - Monthly schedules keep the chosen day; short months use their last day (31st → 28/29/30, then back to 31st).
  - **Rules** match the payee/description (contains, starts with, exact, or a regular expression), optionally limited by type and amount range. The first matching rule in your order sets the category; any rule may rename the payee. Transfers are never touched. Rules apply on import, as a suggestion in quick-add, and on demand to past uncategorised entries.
  - **Import** runs in the browser: CSV is parsed by Looma itself (so day-first dates like 03/12 aren't misread as US dates); Excel (.xlsx/.xls) is read with SheetJS, loaded only on the import screen. PDF import moved to Phase 4.
  - Import templates are recognised by the file's header row. Each imported row gets a fingerprint (account, date, amount, description, plus an occurrence number so two identical coffees on one day both count), so re-importing the same file adds nothing. Rows that match a hand-entered transaction (same amount within ±3 days) are shown unticked as "possible duplicates".
  - Card statements: positive amounts that look like a payment ("PAYMENT RECEIVED") become a transfer from your bank account. Every import is a batch that can be undone in one step.
  - **Budgets** are monthly, one per expense category, in the base currency. Levels: calm, "getting close" at 80%, over at 100%. Rollover (optional) carries both leftovers and overspending, looking back at most 12 months.
  - **Card statement cycle**: a statement's balance is what was owed on the statement day; payments after it (up to the due date) count towards it. Status: paid, due, overdue, or partly paid late. An optional minimum-payment rule (% of the balance with a floor) shows the minimum due. Statements from before tracking started are only judged if their due date came after it.
  - The JSON backup now also includes repeating items, rules, budgets and import templates (backup `format: 2`).
- Phase 3 built and released as **v3.0.0** (2026-12-07). PDF import and reminders moved to a new Phase 4. Decisions:
  - **Loans** are accounts with a negative balance (what you owe). A payment into a loan is split: interest for the month (on the outstanding balance for reducing-rate loans, on the original principal for flat-rate loans) is an expense on the paying account, linked to the loan; the rest is a transfer that lowers the balance. This applies to quick add and repeating items. Payments across currencies, or into a loan without details, stay plain transfers.
  - Amortization is projected from today's outstanding balance and the monthly payment, so the payoff date and remaining interest follow what you actually paid. The prepayment calculator keeps the same monthly payment and shortens the term.
  - **Fixed deposits**: the account balance is the principal (book value); interest accrues day by day for display only. Compounding by period, simple interest for any part period. On maturity the interest is posted as income on the maturity date, then the deposit is either closed (whole amount transferred to the chosen account, the FD archived) or renewed (new principal = principal + interest, same term). Both steps claim the FD atomically, so a double tap does nothing.
  - An FD can be funded from another account as a transfer, but only if its start date is on or after that account's opening date; otherwise the money is already outside that opening balance and would be counted twice.
  - **Lent and borrowed** are their own transaction kinds (`lend`, `borrow`), with a role (lent, paid for them, repaid them, borrowed, got back). They move account balances but are never spending or income. A person's balance is the sum in the base currency; positive means they owe you. People with history are archived rather than deleted.
  - **Goals** track progress either from linked accounts (their combined balance in the base currency) or from an amount added by hand. With a target date, the monthly figure is what's left divided by the months left.
  - **Cash-flow forecast** covers bank and cash accounts only, and uses known future events: repeating items, card statement dues (and unbilled spending on the next due date), loan payments and FD maturities. A card bill or loan payment that a repeating transfer already covers is not counted twice. Everyday spending is not guessed.
  - **Net-worth history** is rebuilt from postings: each account's balance at each month end, converted at that month end's stored rates. An account counts only from its opening date. Nothing is snapshotted, so editing a past entry updates the history.
  - The JSON backup now also includes people and goals (backup `format: 3`).
