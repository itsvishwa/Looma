import "server-only";
import { getDb } from "./db";
import type { RateTable } from "@/lib/domain/fx";

/**
 * Exchange rates are fetched once a day from a free, key-less API and cached in your own DB.
 * Only the request for public rates leaves your server: none of your data is sent.
 */
const FX_URL = "https://open.er-api.com/v6/latest/USD";

interface FxDoc {
  _id: string; // UTC date "YYYY-MM-DD"
  usdRates: Record<string, number>;
  fetchedAt: Date;
}

async function col() {
  return (await getDb()).collection<FxDoc>("fxRates");
}

let inflight: Promise<FxDoc | null> | null = null;

async function fetchToday(): Promise<FxDoc | null> {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const res = await fetch(FX_URL, { signal: AbortSignal.timeout(4000), cache: "no-store" });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: string; rates?: Record<string, number> };
    if (json.result !== "success" || !json.rates) return null;
    const doc: FxDoc = { _id: today, usdRates: json.rates, fetchedAt: new Date() };
    await (await col()).replaceOne({ _id: today }, doc, { upsert: true });
    return doc;
  } catch {
    return null;
  }
}

/** Latest known USD rates, refreshing at most once per day. */
async function latestUsdRates(): Promise<Record<string, number>> {
  const c = await col();
  const latest = await c.find().sort({ _id: -1 }).limit(1).next();
  const today = new Date().toISOString().slice(0, 10);
  if (latest && latest._id >= today) return latest.usdRates;
  // Don't hammer the API if it's failing: retry at most every 30 minutes.
  if (!latest || Date.now() - latest.fetchedAt.getTime() > 30 * 60 * 1000) {
    inflight ??= fetchToday().finally(() => (inflight = null));
    const fresh = await inflight;
    if (fresh) return fresh.usdRates;
  }
  return latest?.usdRates ?? {};
}

/** Rates as of a calendar date (uses the closest earlier stored day; falls back to latest). */
async function usdRatesOn(date: string): Promise<Record<string, number>> {
  const today = new Date().toISOString().slice(0, 10);
  if (date >= today) return latestUsdRates();
  const c = await col();
  const onOrBefore = await c.find({ _id: { $lte: date } }).sort({ _id: -1 }).limit(1).next();
  if (onOrBefore) return onOrBefore.usdRates;
  return latestUsdRates();
}

export async function rateTable(
  base: string,
  overrides: Record<string, number>,
  date?: string,
): Promise<RateTable> {
  const usdRates = date ? await usdRatesOn(date) : await latestUsdRates();
  return { base, usdRates, overrides };
}

export async function fxLastUpdated(): Promise<Date | null> {
  const latest = await (await col()).find().sort({ _id: -1 }).limit(1).next();
  return latest?.fetchedAt ?? null;
}
