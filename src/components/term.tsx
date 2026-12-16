"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { GLOSSARY, type GlossaryId } from "@/lib/glossary";

/**
 * A financial word with a small (?) that explains it in plain English.
 * Usage: <Term id="utilization" example="You've used 45,000 of 100,000." />
 */
export function Term({
  id,
  children,
  example,
  className,
}: {
  id: GlossaryId;
  /** Override the displayed word (defaults to the glossary term). */
  children?: ReactNode;
  /** A personal example using the user's own numbers. Replaces the generic example. */
  example?: string;
  className?: string;
}) {
  const entry = GLOSSARY[id];
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; above: boolean } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popId = useId();

  const place = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(320, vw - 24);
    const left = Math.min(Math.max(12, r.left + r.width / 2 - width / 2), vw - width - 12);
    const popH = popRef.current?.offsetHeight ?? 160;
    const above = r.bottom + popH + 16 > vh && r.top > popH + 16;
    setPos({ top: above ? r.top - popH - 8 : r.bottom + 8, left, width, above });
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!popRef.current?.contains(t) && !btnRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onScroll = () => place();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open, place]);

  const canHover = () => typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;

  const ex = example ?? ("example" in entry ? entry.example : undefined);
  const tip = "tip" in entry ? entry.tip : undefined;

  return (
    <span className={`inline-flex items-center gap-1 ${className ?? ""}`}>
      <span>{children ?? entry.term}</span>
      <button
        ref={btnRef}
        type="button"
        aria-label={`What does “${entry.term}” mean?`}
        aria-expanded={open}
        aria-controls={open ? popId : undefined}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        onMouseEnter={() => {
          if (!canHover()) return;
          hoverTimer.current = setTimeout(() => setOpen(true), 350);
        }}
        onMouseLeave={() => {
          if (hoverTimer.current) clearTimeout(hoverTimer.current);
        }}
        className="relative inline-flex size-[18px] shrink-0 after:absolute after:-inset-[11px] after:content-[''] items-center justify-center rounded-full border border-line bg-surface text-[11px] font-semibold leading-none text-muted transition-colors hover:border-accent hover:text-accent"
      >
        ?
      </button>
      {open &&
        createPortal(
          <div
            ref={popRef}
            id={popId}
            role="dialog"
            aria-label={entry.term}
            className="fade-in fixed z-50 rounded-2xl border border-line bg-surface p-4 text-left text-sm font-normal normal-case tracking-normal text-ink shadow-soft"
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? 0, width: pos?.width ?? 320, boxShadow: "0 8px 30px rgb(0 0 0 / 0.12)" }}
            onMouseLeave={() => canHover() && setOpen(false)}
          >
            <p className="mb-1 font-semibold">{entry.term}</p>
            <p className="leading-relaxed text-ink/90">{entry.short}</p>
            {ex && <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 leading-relaxed text-ink/80">{ex}</p>}
            {tip && <p className="mt-2 leading-relaxed text-muted">💡 {tip}</p>}
            <Link href="/glossary" className="mt-3 inline-block text-xs text-accent hover:underline" onClick={() => setOpen(false)}>
              All money words →
            </Link>
          </div>,
          document.body,
        )}
    </span>
  );
}
