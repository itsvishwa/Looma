import "server-only";
import { cache } from "react";
import { requireOwner } from "./auth";
import { accountsWithBalances } from "./accounts";
import { listCategories } from "./categories";
import { listPeople } from "./people";
import { processDueRecurring } from "./recurring";
import { todayIn } from "@/lib/domain/dates";
import type { AccountWithBalance, Category } from "@/lib/domain/types";

/** Everything most pages need, loaded once per request. */
export const loadContext = cache(async () => {
  const settings = await requireOwner();
  const today = todayIn(settings.timeZone);
  // Post any automatic repeating items that came due since the last visit (before balances are read).
  try {
    await processDueRecurring(settings, today);
  } catch (e) {
    console.error("Recurring catch-up failed", e);
  }
  const [{ accounts, missingRates }, categories, people] = await Promise.all([
    accountsWithBalances(settings, { includeArchived: true }),
    listCategories({ includeArchived: true }),
    listPeople({ includeArchived: true }),
  ]);
  return {
    settings,
    today,
    /** Active (non-archived) accounts. */
    accounts: accounts.filter((a) => !a.archived),
    allAccounts: accounts,
    accountsById: Object.fromEntries(accounts.map((a) => [a.id, a])) as Record<string, AccountWithBalance>,
    categories: categories.filter((c) => !c.archived),
    categoriesById: Object.fromEntries(categories.map((c) => [c.id, c])) as Record<string, Category>,
    /** Names of people, for lend / borrow entries. */
    peopleById: Object.fromEntries(people.map((p) => [p.id, p.name])) as Record<string, string>,
    missingRates,
  };
});
