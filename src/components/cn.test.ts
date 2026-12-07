import { describe, expect, it } from "vitest";
import { cn } from "./ui";

describe("cn", () => {
  it("lets later utilities win a clash", () => {
    expect(cn("px-4 h-12 text-[15px] text-ink", "h-10 text-sm")).toBe("px-4 text-ink h-10 text-sm");
    expect(cn("bg-surface-2 rounded-full", "bg-accent")).toBe("rounded-full bg-accent");
    expect(cn("mb-6 mt-1", "mb-0")).toBe("mt-1 mb-0");
  });
  it("keeps variants and unrelated utilities", () => {
    expect(cn("text-lg sm:text-xl", "text-muted")).toBe("text-lg sm:text-xl text-muted");
    expect(cn("text-center text-sm", false, null, "font-medium")).toBe("text-center text-sm font-medium");
    expect(cn("p-5", "px-3")).toBe("p-5 px-3");
  });
});
