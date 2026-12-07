"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Shows a gentle "Saved" pill when the URL has ?saved=1, then tidies the URL. */
export function SavedToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const saved = params.get("saved");
  // Which message is showing, and a counter so saving again restarts the timer.
  const [shown, setShown] = useState<{ label: string; n: number } | null>(null);

  useEffect(() => {
    if (!saved) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShown((s) => ({ label: saved === "sessions" ? "Signed out of other devices" : "Saved ✓", n: (s?.n ?? 0) + 1 }));
    const next = new URLSearchParams(params);
    next.delete("saved");
    const qs = next.toString();
    router.replace(pathname + (qs ? `?${qs}` : ""), { scroll: false });
  }, [saved, params, pathname, router]);

  // Its own effect: tidying the URL above re-runs that one, which must not cancel the hide timer.
  const n = shown?.n;
  useEffect(() => {
    if (n === undefined) return;
    const t = setTimeout(() => setShown(null), 2200);
    return () => clearTimeout(t);
  }, [n]);

  if (!shown) return null;
  return (
    <div
      role="status"
      className="fade-in fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-bg shadow-lg"
    >
      {shown.label}
    </div>
  );
}
