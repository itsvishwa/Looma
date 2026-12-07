"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "./ui";

export interface PickerOption {
  value: string;
  label: string;
  /** Secondary text, e.g. the currency's full name. Also searched. */
  hint?: string;
  /** Options with the same group are shown under a small heading. */
  group?: string;
  icon?: ReactNode;
}

/**
 * Looma's dropdown: a styled replacement for <select> that matches the rest of the UI.
 * Submits through a hidden input (`name`), so it works in normal and GET forms.
 */
export function Picker({
  options,
  name,
  value: controlled,
  defaultValue,
  onChange,
  placeholder = "Choose…",
  searchable,
  searchPlaceholder = "Search",
  disabled,
  id,
  className,
  size = "md",
  "aria-label": ariaLabel,
}: {
  options: PickerOption[];
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  /** Show a search box. Defaults to on for lists longer than 12. */
  searchable?: boolean;
  searchPlaceholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  size?: "md" | "sm";
  "aria-label"?: string;
}) {
  const [uncontrolled, setUncontrolled] = useState(defaultValue ?? "");
  const value = controlled ?? uncontrolled;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null);
  const [sheet, setSheet] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const showSearch = searchable ?? options.length > 12;

  const selected = options.find((o) => o.value === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const starts = options.filter((o) => o.label.toLowerCase().startsWith(q));
    const rest = options.filter(
      (o) => !starts.includes(o) && (o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q)),
    );
    // While searching, drop groups (and duplicates, e.g. a currency in both "Common" and "All").
    const seen = new Set<string>();
    return [...starts, ...rest]
      .filter((o) => (seen.has(o.value) ? false : (seen.add(o.value), true)))
      .map((o) => ({ ...o, group: undefined }));
  }, [options, query]);

  function choose(v: string) {
    if (controlled === undefined) setUncontrolled(v);
    onChange?.(v);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function openList() {
    setPos(null);
    if (disabled) return;
    setQuery("");
    const idx = options.findIndex((o) => o.value === value);
    setActive(Math.max(0, idx));
    setOpen(true);
  }

  // Phones get a bottom sheet; larger screens a dropdown anchored to the trigger (flipping up if needed).
  useLayoutEffect(() => {
    if (!open) return;
    const isSheet = window.matchMedia("(max-width: 639px)").matches;
    // Measuring the viewport has to happen after open; this is the intended layout-effect use.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSheet(isSheet);
    const place = () => {
      const r = triggerRef.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom;
      const up = below < 340 && r.top > below;
      setPos({
        left: r.left,
        width: Math.max(r.width, 224),
        ...(up ? { bottom: window.innerHeight - r.top + 8 } : { top: r.bottom + 8 }),
      });
    };
    place();
    if (isSheet) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, showSearch]);

  // Once the panel is mounted: focus the search box (not on phones, where it would pop the keyboard
  // over the list) and bring the selected option into view.
  const mounted = open && pos !== null;
  useEffect(() => {
    if (!mounted) return;
    if (showSearch && !sheet) searchRef.current?.focus({ preventScroll: true });
    listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
  }, [mounted, showSearch, sheet]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!rootRef.current?.contains(t) && !panelRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(filtered.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const o = filtered[active];
      if (o) choose(o.value);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className={cn("relative", className)} onKeyDown={onKeyDown}>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        className={cn(
          "flex w-full items-center gap-2 rounded-2xl border border-line bg-surface text-left text-ink outline-none transition-colors focus-visible:border-accent disabled:opacity-60",
          size === "sm" ? "h-10 px-3.5 text-sm" : "h-12 px-4 text-[15px]",
          open && "border-accent",
        )}
      >
        {selected?.icon && <span className="shrink-0">{selected.icon}</span>}
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-muted/70")}>
          {selected ? selected.label : placeholder}
          {selected?.hint && size === "md" && <span className="ml-2 text-muted">{selected.hint}</span>}
        </span>
        <ChevronDown size={size === "sm" ? 15 : 17} className={cn("shrink-0 text-muted transition-transform", open && "rotate-180")} />
      </button>

      {open &&
        pos &&
        createPortal(
          <>
            {sheet && <div className="fade-in fixed inset-0 z-50 bg-black/25" aria-hidden onClick={() => setOpen(false)} />}
            <div
              ref={panelRef}
              onKeyDown={onKeyDown}
              className={cn(
                "fade-in fixed z-50 overflow-hidden border border-line bg-surface",
                sheet ? "inset-x-0 bottom-0 flex max-h-[80dvh] flex-col rounded-t-3xl" : "rounded-2xl",
              )}
              style={{
                boxShadow: "0 12px 40px rgb(0 0 0 / 0.14)",
                ...(sheet ? { paddingBottom: "env(safe-area-inset-bottom)" } : { left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }),
              }}
            >
              {sheet && (
                <div className="flex items-center justify-between px-5 pb-1 pt-4">
                  <p className="font-semibold">{ariaLabel ?? placeholder}</p>
                  <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="-mr-2 rounded-full p-2 text-muted hover:bg-surface-2">
                    <X size={18} />
                  </button>
                </div>
              )}
          {showSearch && (
            <div className={cn("border-b border-line", sheet ? "px-4 pb-3 pt-1" : "p-2")}>
              <div className="relative">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  aria-controls={listId}
                  aria-activedescendant={filtered[active] ? `${listId}-${active}` : undefined}
                  className="h-10 w-full rounded-xl bg-surface-2 pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted focus-visible:outline-none"
                />
              </div>
            </div>
          )}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            className={cn("overflow-y-auto overscroll-contain p-1.5", sheet ? "flex-1 px-3 pb-4" : "max-h-72")}
          >
            {filtered.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Nothing matches “{query}”</li>}
            {filtered.map((o, i) => {
              const heading = o.group && o.group !== filtered[i - 1]?.group ? o.group : null;
              const isSelected = o.value === value;
              return (
                <li key={`${o.group ?? ""}:${o.value}`} role="presentation">
                  {heading && (
                    <p className={cn("px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted", i > 0 ? "pt-3" : "pt-1.5")}>
                      {heading}
                    </p>
                  )}
                  <div
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={isSelected}
                    data-index={i}
                    onPointerMove={() => setActive(i)}
                    onClick={() => choose(o.value)}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-xl px-3 transition-colors",
                      sheet ? "py-3.5 text-[15px]" : "py-2.5 text-sm",
                      i === active ? "bg-surface-2" : "",
                      isSelected && "font-medium",
                    )}
                  >
                    {o.icon && <span className="shrink-0 text-base leading-none">{o.icon}</span>}
                    <span className="min-w-0 flex-1 truncate">
                      {o.label}
                      {o.hint && <span className="ml-2 font-normal text-muted">{o.hint}</span>}
                    </span>
                    {isSelected && <Check size={16} className="shrink-0 text-accent" />}
                  </div>
                </li>
              );
            })}
          </ul>
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
