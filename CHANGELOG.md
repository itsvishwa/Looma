# Changelog

All notable changes to Looma. Versions follow [semantic versioning](https://semver.org).

## [3.2.1] - 2026-12-16

Friendlier on phones.

### Fixed
- On iPhones, tapping a text field zoomed the page in, and it stayed zoomed. Fields are now 16px on touch screens, the size Safari needs to leave the page alone. Double-tapping a button no longer zooms either; pinch zoom still works.
- On narrow phones, budget rows squeezed the category name out of sight. The amount now moves to its own line when the name needs the room.

### Changed
- Small things are easier to tap without looking any different. The (?) help buttons, links like "Details", "Forecast", "+ Note" and "Show more", and the category Edit / Hide buttons now respond to a larger area around them.
- The budget edit and delete buttons are bigger and further apart, and "Repeat this every month…" sits further from Delete on a transaction.
- The logo at the top left is just the stones now, without the tile behind them.

## [3.2.0] - 2026-12-16

### Added
- **Suggestions for "Where / who"** when adding an expense, so you don't have to type the usual places every time.
  - Tap the field and common ones appear (PickMe, Uber, Keells, Cargills Food City, Dialog, CEB, Daraz…), leaving out ones already in your Recent row.
  - Start typing and your own past payees come first, then matching common ones. Any word matches, so "food" finds Cargills Food City and PickMe Food.
  - Picking a common payee fills in its usual category, e.g. PickMe → Transport, Keells → Groceries, CEB → Bills & utilities, if you still have that category. Your own rules win, and a category you picked yourself is never changed.

### Changed
- On phones, the number pad hides while you type in a text field, so it no longer covers the suggestions under it.
- A category filled in from a past payee now follows the payee: pick a different one and the category changes with it.

## [3.1.1] - 2026-12-07

### Fixed
- The "Saved ✓" message after saving stayed at the top of the screen until the page was refreshed. It now disappears by itself after a couple of seconds.

## [3.1.0] - 2026-12-07

### Added
- **Installment plans on credit cards** (e.g. a phone over 12 months). The whole amount still counts as owed, so your available credit and net worth stay right, but each statement only bills one installment.
  - When adding a card, tick "Part of this is on an installment plan" and enter the monthly installment and how many are still to come, plus the exact amount left if your bank rounds the last one. A live hint shows what your latest statement should be, so you can check it against your bill.
  - On the card's page: see each plan's progress, what's still to come and when the next installment is billed; add a new purchase (optionally recording it on the card); mark a plan as settled early; or remove one added by mistake.

### Fixed
- A card's statement, what's left to pay, the dues on Home and the cash-flow forecast counted installments that weren't billed yet. For example, Rs 380,660 owed with Rs 324,795 still on a plan showed the full amount as due instead of the Rs 55,865 on the bill.
- The card's interest estimate leaves out installments that aren't billed yet.

## [3.0.1] - 2026-12-07

A full UI review: spacing, sizes, colours and motion made consistent across every page, on desktop and phone, light and dark.

### Fixed
- The loading animation never showed its stones (the CSS build dropped the animation duration), so only "Loading…" appeared. The Cairn now stacks itself properly, with a soft glow, and a thin progress bar runs across the top of the screen on every page load.
- Size overrides on shared components were silently ignored, so some fields and buttons next to each other had different heights (e.g. the budget form). Later classes now win.
- A closed fixed deposit still offered "Close / Renew" and showed a value today. It now shows what was deposited, the interest earned and the amount paid out.
- Charts were scaled down on phones until their labels were about 5px tall. They now draw at their real width.
- The forecast's axis could repeat a label (e.g. "Rs 2.4M" twice).
- Removing a person now asks for confirmation.
- A loan that has only just started being paid down shows "<1%" instead of "0%".

### Changed
- Section spacing, back links, range switchers, notices and buttons now use the same shared components everywhere.
- Buttons look disabled while saving, and small buttons are at least 40px tall.
- Skeleton loading screens for People, a person, Net worth and the Forecast.
- Phone layout: amounts no longer wrap or collide on Home and People, the account type picker fills both rows, and long account names in goals are truncated.
- Divider lines in rounded lists run straight, and the exchange-rate Save button is visible again.

## [3.0.0] - 2026-12-07

**Phase 3: Full picture.** Loans, deposits, people and goals, plus where your money is heading and where it's been.

### Added
- **Loans** (new account type).
  - Principal, rate (reducing balance or flat), tenure and first payment date; the monthly payment is worked out for you.
  - Paying a loan splits the payment: the interest part is an expense (shown on the paying account), the rest is a transfer that lowers what you owe. Works from quick add and from repeating items.
  - Loan page: paid-off progress, next payment, payoff date, interest paid so far and still to pay, and the full payment plan.
  - "Pay it off sooner" calculator: months saved and interest saved for an extra payment.
- **Fixed deposits** (new account type).
  - Rate, compounding (monthly, quarterly, yearly or at maturity), start and maturity dates.
  - Optionally funded from another account, as a transfer.
  - Accrued interest and value today, value at maturity, days left.
  - When it matures: close it into a chosen account, or renew it for the same term (optionally at a new rate). Interest is recorded as income on the maturity date.
- **People** (money lent and borrowed).
  - Lent, paid for them, repaid them, borrowed, got back.
  - Balance per person ("owes you" / "you owe"), history, and a one-tap settle up.
  - Never counted as spending or income.
- **Goals** (Plan → Goals). A target, an optional date and an icon. Progress comes from linked accounts or from money added by hand, with a "save this much a month" figure.
- **Cash-flow forecast** (Plan → Forecast). 30, 60 or 90 days of bank and cash balances, from repeating items, card bills, loan payments and FD maturities, with a warning when an account could go below zero. Hover the chart for any day.
- **Net-worth history** (Home → Net worth). Monthly net worth for 6, 12, 24 months or all time, with a table view. Home shows the change since last month and a sparkline.
- **Coming up** on Home now includes loan payments and maturing deposits.
- A **People** tab in the navigation, and a People summary on Accounts.
- New explainers: reducing balance, compounding, prepayment, outstanding, owes you, settle up, goal, forecast, net-worth history.

### Changed
- Forms keep what you typed when saving fails.
- The JSON backup also includes people and goals (`format: 3`). CSV export adds a person column.
- PDF import and reminders moved to Phase 4.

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

[3.2.1]: https://github.com/itsvishwa/Looma/releases/tag/v3.2.1
[3.2.0]: https://github.com/itsvishwa/Looma/releases/tag/v3.2.0
[3.1.1]: https://github.com/itsvishwa/Looma/releases/tag/v3.1.1
[3.1.0]: https://github.com/itsvishwa/Looma/releases/tag/v3.1.0
[3.0.1]: https://github.com/itsvishwa/Looma/releases/tag/v3.0.1
[3.0.0]: https://github.com/itsvishwa/Looma/releases/tag/v3.0.0
[2.0.0]: https://github.com/itsvishwa/Looma/releases/tag/v2.0.0
