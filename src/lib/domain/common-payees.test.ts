import { describe, expect, it } from "vitest";
import { COMMON_PAYEES, commonCategory, suggestPayees } from "./common-payees";

const names = (r: { name: string }[]) => r.map((c) => c.name);

describe("suggestPayees", () => {
  it("offers popular ones on an empty expense field, skipping ones you've used", () => {
    const r = suggestPayees({ query: "", past: ["keells"], kind: "expense" });
    expect(names(r)).not.toContain("Keells");
    expect(names(r)).toContain("PickMe");
    expect(r).toHaveLength(6);
    // The everyday ones lead.
    expect(names(r).slice(0, 2)).toEqual(["PickMe", "Uber"]);
  });

  it("offers nothing on an empty field for income or transfers", () => {
    expect(suggestPayees({ query: "", past: [], kind: "income" })).toEqual([]);
    expect(suggestPayees({ query: "", past: [], kind: "transfer" })).toEqual([]);
  });

  it("puts your own payees first, then common ones, without duplicates", () => {
    const r = suggestPayees({ query: "pick", past: ["Pickme"], kind: "expense" });
    expect(r[0]).toEqual({ name: "Pickme", past: true });
    expect(names(r)).toContain("PickMe Food");
    expect(names(r).filter((n) => n.toLowerCase() === "pickme")).toHaveLength(1);
  });

  it("matches the start of any word", () => {
    expect(names(suggestPayees({ query: "food", past: [], kind: "expense" }))).toEqual(
      expect.arrayContaining(["Cargills Food City", "PickMe Food"]),
    );
    expect(names(suggestPayees({ query: "mobitel", past: [], kind: "expense" }))).toEqual(["SLT-Mobitel"]);
    // Not in the middle of a word.
    expect(names(suggestPayees({ query: "eell", past: [], kind: "expense" }))).toEqual([]);
  });

  it("leaves out what you've already typed exactly", () => {
    expect(names(suggestPayees({ query: "Uber", past: [], kind: "expense" }))).toEqual(["Uber Eats"]);
  });

  it("only suggests your own payees for income", () => {
    const r = suggestPayees({ query: "u", past: ["Upwork"], kind: "income" });
    expect(names(r)).toEqual(["Upwork"]);
  });

  it("stops at the limit", () => {
    expect(suggestPayees({ query: "a", past: [], kind: "expense", limit: 3 })).toHaveLength(3);
  });
});

describe("commonCategory", () => {
  it("knows the usual category, ignoring case", () => {
    expect(commonCategory("pickme")).toBe("Transport");
    expect(commonCategory("Keells")).toBe("Groceries");
    expect(commonCategory("My corner shop")).toBeUndefined();
  });

  it("has no duplicate names", () => {
    const keys = COMMON_PAYEES.map((c) => c.name.toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
  });
});
