import type { Rule } from "./types";

export interface RuleSubject {
  /** Payee or statement description. */
  text: string;
  kind: "expense" | "income" | "transfer";
  /** Positive minor units. */
  amount?: number;
}

export interface RuleResult {
  categoryId?: string;
  payee?: string;
  /** The rule that decided the category (or rename), for "why?" hints. */
  ruleId?: string;
}

/** Collapse whitespace and case so "KEELLS  SUPER - COLOMBO" matches "keells super". */
export function normalizeText(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

const regexCache = new Map<string, RegExp | null>();
function toRegex(pattern: string): RegExp | null {
  if (!regexCache.has(pattern)) {
    try {
      regexCache.set(pattern, new RegExp(pattern, "i"));
    } catch {
      regexCache.set(pattern, null);
    }
  }
  return regexCache.get(pattern)!;
}

/** Is this a valid rule pattern? (Regex rules must compile and stay reasonably short.) */
export function patternError(pattern: string, match: Rule["match"]): string | null {
  if (!pattern.trim()) return "Type the words to look for.";
  if (pattern.length > 120) return "Keep it under 120 characters.";
  if (match === "regex" && !toRegex(pattern)) return "That pattern isn't valid.";
  return null;
}

export function ruleMatches(rule: Rule, subject: RuleSubject): boolean {
  if (subject.kind === "transfer") return false;
  if (rule.kind && rule.kind !== subject.kind) return false;
  if (subject.amount !== undefined) {
    if (rule.minAmount !== undefined && subject.amount < rule.minAmount) return false;
    if (rule.maxAmount !== undefined && subject.amount > rule.maxAmount) return false;
  }
  const text = normalizeText(subject.text);
  if (!text) return false;
  const p = normalizeText(rule.pattern);
  switch (rule.match) {
    case "contains":
      return text.includes(p);
    case "starts":
      return text.startsWith(p);
    case "equals":
      return text === p;
    case "regex": {
      const rx = toRegex(rule.pattern);
      return rx ? rx.test(subject.text) : false;
    }
  }
}

/**
 * Apply rules in order. The first matching rule that sets a category wins the category;
 * the first that renames wins the payee. (So a "rename only" rule can sit above category rules.)
 */
export function applyRules(rules: Rule[], subject: RuleSubject): RuleResult {
  const out: RuleResult = {};
  for (const rule of [...rules].sort((a, b) => a.order - b.order)) {
    if (!ruleMatches(rule, subject)) continue;
    if (rule.categoryId && out.categoryId === undefined) {
      out.categoryId = rule.categoryId;
      out.ruleId = rule.id;
    }
    if (rule.renameTo && out.payee === undefined) {
      out.payee = rule.renameTo;
      out.ruleId ??= rule.id;
    }
    if (out.categoryId !== undefined && out.payee !== undefined) break;
  }
  return out;
}
