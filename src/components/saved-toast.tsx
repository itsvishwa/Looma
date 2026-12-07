"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Shows a gentle "Saved" pill when the URL has ?saved=1, then tidies the URL. */
export function SavedToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const saved = params.get("saved");
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!saved) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVisible(true);
    const next = new URLSearchParams(params);
    next.delete("saved");
    const qs = next.toString();
    router.replace(pathname + (qs ? `?${qs}` : ""), { scroll: false });
    const t = setTimeout(() => setVisible(false), 2200);
    return () => clearTimeout(t);
  }, [saved, params, pathname, router]);

  if (!visible) return null;
  const label = saved === "sessions" ? "Signed out of other devices" : "Saved ✓";
  return (
    <div
      role="status"
      className="fade-in fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-bg shadow-lg"
    >
      {label}
    </div>
  );
}
