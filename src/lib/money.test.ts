import { describe, expect, it } from "vitest";
import { convertMinor, currencyDecimals, formatMoney, parseAmount, toDecimalString } from "./money";

describe("money", () => {
  it("knows currency precision", () => {
    expect(currencyDecimals("USD")).toBe(2);
    expect(currencyDecimals("JPY")).toBe(0);
    expect(currencyDecimals("KWD")).toBe(3);
  });

  it("parses user input into minor units", () => {
    expect(parseAmount("1,250.50", "USD")).toBe(125050);
    expect(parseAmount("12", "LKR")).toBe(1200);
    expect(parseAmount("0.005", "USD")).toBe(1); // rounds half up
    expect(parseAmount("0.004", "USD")).toBe(0);
    expect(parseAmount("-3.5", "USD")).toBe(-350);
    expect(parseAmount("1500", "JPY")).toBe(1500);
    expect(parseAmount(".5", "USD")).toBe(50);
    expect(parseAmount("abc", "USD")).toBeNull();
    expect(parseAmount("", "USD")).toBeNull();
    expect(parseAmount("1.2.3", "USD")).toBeNull();
  });

  it("round-trips decimal strings", () => {
    expect(toDecimalString(125050, "USD")).toBe("1250.50");
    expect(toDecimalString(-5, "USD")).toBe("-0.05");
    expect(toDecimalString(1500, "JPY")).toBe("1500");
  });

  it("converts between currencies", () => {
    expect(convertMinor(10000, "USD", "LKR", 300)).toBe(3000000);
    expect(convertMinor(1000, "JPY", "USD", 0.0067)).toBe(670);
    expect(convertMinor(500, "USD", "USD", 999)).toBe(500);
  });

  it("formats", () => {
    expect(formatMoney(125050, "USD")).toBe("$1,250.50");
    expect(formatMoney(-125050, "USD")).toBe("-$1,250.50");
  });
});
