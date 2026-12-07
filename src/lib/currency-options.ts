import { allCurrencies, currencyName } from "./money";
import type { PickerOption } from "@/components/picker";

export const POPULAR_CURRENCIES = ["LKR", "USD", "EUR", "GBP", "INR", "AUD", "CAD", "SGD", "AED", "JPY"];

/** Currency picker options: common ones first, then every ISO currency. */
export function currencyOptions(codes: string[] = allCurrencies()): PickerOption[] {
  const popular = POPULAR_CURRENCIES.filter((c) => codes.includes(c)).map((code) => ({
    value: code,
    label: code,
    hint: currencyName(code),
    group: "Common",
  }));
  const rest = codes.map((code) => ({ value: code, label: code, hint: currencyName(code), group: "All currencies" }));
  return [...popular, ...rest];
}
