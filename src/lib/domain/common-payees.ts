/**
 * Common places people pay, suggested in quick add so you don't have to type them.
 * Each one carries the name of a default category; it's only used if you still
 * have a category with that name.
 */
export interface CommonPayee {
  name: string;
  category: string;
}

const list = (category: string, names: string[]): CommonPayee[] => names.map((name) => ({ name, category }));

export const COMMON_PAYEES: CommonPayee[] = [
  ...list("Groceries", ["Keells", "Cargills Food City", "Arpico Supercentre", "Glomark", "Laugfs Supermarket", "SPAR"]),
  ...list("Transport", ["PickMe", "Uber", "Kangaroo Cabs", "Bus", "Train", "Parking"]),
  ...list("Fuel", ["Ceypetco", "Lanka IOC", "Sinopec"]),
  ...list("Dining out", ["PickMe Food", "Uber Eats", "KFC", "Pizza Hut", "Domino's", "McDonald's", "Burger King", "Java Lounge"]),
  ...list("Bills & utilities", ["Dialog", "SLT-Mobitel", "Hutch", "CEB", "LECO", "Water Board", "Litro Gas", "Laugfs Gas"]),
  ...list("Shopping", ["Daraz", "Odel", "Abans", "Singer", "Softlogic", "Fashion Bug", "Cool Planet", "Amazon", "AliExpress"]),
  ...list("Health", ["Osu Sala", "Healthguard", "Asiri Hospital", "Nawaloka Hospital", "Durdans Hospital", "Lanka Hospitals"]),
  ...list("Subscriptions", ["Netflix", "Spotify", "YouTube Premium", "Apple", "Google One", "PEO TV"]),
  ...list("Entertainment", ["Scope Cinemas", "Savoy Cinema"]),
  ...list("Travel", ["SriLankan Airlines", "Booking.com", "Airbnb"]),
];

/** Shown when the field is empty: the everyday ones first. */
const POPULAR = ["Keells", "PickMe", "Uber", "Cargills Food City", "Dialog", "CEB", "Daraz", "Uber Eats"];

export interface PayeeChoice {
  name: string;
  /** Set when it comes from your own history. */
  past?: true;
}

const norm = (s: string) => s.trim().toLowerCase();

/** True when the query starts the name, or starts any word in it ("food" → "Cargills Food City"). */
function startsAWord(name: string, q: string): boolean {
  const n = norm(name);
  return n.startsWith(q) || n.split(/[\s\-.]+/).some((w) => w.startsWith(q));
}

/**
 * What to suggest under "Where / who". Your own payees come first; common ones
 * fill in for expenses. Anything you've already typed exactly is left out.
 */
export function suggestPayees({
  query,
  past,
  kind,
  common = COMMON_PAYEES,
  limit = 6,
}: {
  query: string;
  past: string[];
  kind: "expense" | "income" | "transfer";
  common?: CommonPayee[];
  limit?: number;
}): PayeeChoice[] {
  const q = norm(query);
  const seen = new Set<string>();
  const out: PayeeChoice[] = [];
  const add = (name: string, isPast: boolean) => {
    const key = norm(name);
    if (!key || key === q || seen.has(key) || out.length >= limit) return;
    seen.add(key);
    out.push(isPast ? { name, past: true } : { name });
  };

  if (!q) {
    // Empty field: your history already shows as "Recent", so only offer the common ones you haven't used.
    if (kind !== "expense") return [];
    const used = new Set(past.map(norm));
    for (const name of [...POPULAR, ...common.map((c) => c.name)]) if (!used.has(norm(name))) add(name, false);
    return out;
  }

  for (const p of past) if (norm(p).includes(q)) add(p, true);
  if (kind === "expense") {
    for (const c of common) if (startsAWord(c.name, q)) add(c.name, false);
  }
  return out;
}

/** The default category name for a common payee, if it is one. */
export function commonCategory(name: string, common = COMMON_PAYEES): string | undefined {
  const key = norm(name);
  return common.find((c) => norm(c.name) === key)?.category;
}
