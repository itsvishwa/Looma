# Changelog

All notable changes to Looma. Versions follow [semantic versioning](https://semver.org).

## [2.0.0] - 2026-12-07

**Phase 2: Automation.** The routine parts of tracking money now happen on their own.

### Added
- **Repeating entries** (Plan → Repeating). Income, expenses and transfers that repeat every N days, weeks, months or years, ending never, after a number of times, or on a date.
  - *Add automatically*: posted on the day, including dates missed while the app wasn't open.
  - *Ask me first*: waits on Home and Plan for an OK, with the amount ready to change, or skip it.
  - "Repeat this every month…" on any transaction turns it into a repeating item.
  - An item that can't be posted (e.g. its account was removed) pauses and says why.
- **Rules** (Settings → Rules). Match on payee text (contains, starts with, exact, or a regular expression), optionally by type and amount range, then set a category and/or rename the payee.
  - Reorder rules, since the first match wins.
  - Apply them to past uncategorised transactions.
  - Quick add suggests a category from your rules as you type.
- **Import bank statements** (Activity → Import). CSV and Excel (.xlsx, .xls) files, read in your browser.
  - Automatic column detection, day/month order, one or two amount columns, and a "spending shows as positive" switch for card statements.
  - Save the column setup as a template, recognised automatically next time.
  - Review before adding: category, payee and type per row.
  - Rows already imported are skipped. Possible duplicates of hand-entered transactions are unticked.
  - Card payments become transfers.
  - Undo a whole import in one tap.
- **Budgets** (Plan → Budgets).
  - A monthly limit per category, with a gentle nudge at 80%.
  - Optional rollover of leftovers and overspending.
  - Month-by-month history and a "% of the month passed" pace hint.
  - Over-budget categories show on Home.
- **Card statement cycles and dues.**
  - Each card shows its last statement: balance, paid so far, what's left by the due date, and unbilled spending since.
  - Past statements, each with its status.
  - Optional minimum-payment rule (% with a floor).
  - Overdue and upcoming statement dues on Home.
- **Coming up** on Home lists card dues together with the next 30 days of repeating items.
- A **Plan** tab in the navigation.

### Changed
- Card due dates now come from the statement cycle (what you owe on the latest statement), not just the next due day.
- The JSON backup also includes repeating items, rules, budgets and import templates (`format: 2`).

## [0.1.0] - 2026-12-07

**Phase 1: Core.**
- Setup wizard with password login.
- Bank, cash and credit card accounts with opening balances.
- Quick add: expense, income and transfer.
- Categories and payees.
- Multi-currency with daily rates and manual overrides.
- Dashboard.
- Plain-English money explainers.
- Reconcile to match your bank.
- CSV and JSON export.
- Installable PWA.

[2.0.0]: https://github.com/itsvishwa/Looma/releases/tag/v2.0.0
