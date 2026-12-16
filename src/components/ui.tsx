import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { formatMoney, type FormatOptions } from "@/lib/money";

const TEXT_SIZE = /^text-(xs|sm|base|lg|[2-9]?xl|\[[\d.]+(px|rem)\])$/;
const GROUPS: Array<[RegExp, string]> = [
  [/^h-/, "h"],
  [/^min-h-/, "min-h"],
  [/^w-/, "w"],
  [/^p-/, "p"],
  [/^px-/, "px"],
  [/^py-/, "py"],
  [/^pr-/, "pr"],
  [/^pl-/, "pl"],
  [/^-?m[tblrxy]?-/, ""],
  [/^gap-/, "gap"],
  [/^rounded(-(none|sm|md|lg|xl|2xl|3xl|xl2|full))?$/, "rounded"],
  [/^shadow(-|$)/, "shadow"],
  [/^bg-/, "bg"],
  [/^font-(normal|medium|semibold|bold)$/, "weight"],
  [/^justify-/, "justify"],
];

/** Which clash group a class belongs to (variant prefixes like `sm:` kept apart), or null. */
function groupOf(cls: string): string | null {
  const i = cls.lastIndexOf(":");
  const variant = i >= 0 ? cls.slice(0, i + 1) : "";
  const u = cls.slice(i + 1);
  if (TEXT_SIZE.test(u)) return variant + "text-size";
  if (u.startsWith("text-") && !/^text-(left|right|center|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)$/.test(u)) return variant + "text-color";
  for (const [re, name] of GROUPS) {
    const m = u.match(re);
    if (m) return variant + (name || m[0]);
  }
  return null;
}

/**
 * Join class names. When two utilities clash (say a primitive's `h-12` and a caller's `h-10`),
 * the later one wins, so `className` overrides on shared components behave as written.
 */
export function cn(...parts: Array<string | false | null | undefined>) {
  const out: string[] = [];
  const seen = new Map<string, number>();
  for (const cls of parts.filter(Boolean).join(" ").split(/\s+/)) {
    if (!cls) continue;
    const g = groupOf(cls);
    if (g !== null && seen.has(g)) out[seen.get(g)!] = "";
    if (g !== null) seen.set(g, out.length);
    out.push(cls);
  }
  return out.filter(Boolean).join(" ");
}

// ——— Buttons ———
type Variant = "primary" | "soft" | "ghost" | "danger";
const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 h-11 text-[15px] font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none select-none";
const variants: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink hover:opacity-90",
  soft: "bg-surface-2 text-ink hover:bg-line",
  ghost: "text-muted hover:text-ink hover:bg-surface-2",
  danger: "bg-rose-soft text-negative hover:opacity-90",
};

export function Button({ variant = "primary", className, ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cn(buttonBase, variants[variant], className)} {...props} />;
}

export function LinkButton({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cn(buttonBase, variants[variant], className)} {...props} />;
}

/** "‹ Accounts": the quiet way back to the parent page. Sits above a page's header. */
export function BackLink({ href, children, inRow = false }: { href: string; children: ReactNode; inRow?: boolean }) {
  return (
    <Link href={href} className={cn("-ml-2 flex w-fit items-center gap-1 rounded-full px-2 py-1 text-sm text-muted hover:text-ink", !inRow && "mb-4")}>
      <ChevronLeft size={16} /> {children}
    </Link>
  );
}

// ——— Surfaces ———
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-xl2 bg-surface p-5 shadow-soft", className)} {...props} />;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between px-1">
      <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted">{children}</h2>
      {action && <span className="[&>a]:tap-area [&>button]:tap-area">{action}</span>}
    </div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl2 border border-dashed border-line px-6 py-10 text-center">
      {icon && <div className="text-3xl opacity-70">{icon}</div>}
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-sm text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Notice({ tone = "calm", icon, children }: { tone?: "calm" | "warn"; icon?: ReactNode; children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-2xl px-4 py-3 text-sm",
        icon ? "flex gap-3" : undefined,
        tone === "warn" ? "bg-warn-soft text-ink" : "bg-accent-soft text-ink",
      )}
    >
      {icon && <span className={cn("mt-0.5 shrink-0", tone === "warn" ? "text-warn" : "text-accent")}>{icon}</span>}
      {icon ? <div className="min-w-0">{children}</div> : children}
    </div>
  );
}

/** A small segmented switch made of links, e.g. "30 days · 60 days · 90 days". */
export function RangeTabs<T extends string | number>({
  options,
  value,
  href,
  label,
  render = (o) => String(o),
}: {
  options: readonly T[];
  value: T;
  href: (o: T) => string;
  label: string;
  render?: (o: T) => ReactNode;
}) {
  return (
    <div className="flex gap-1 rounded-full bg-surface-2 p-1 text-sm" role="tablist" aria-label={label}>
      {options.map((o) => (
        <Link
          key={String(o)}
          href={href(o)}
          scroll={false}
          role="tab"
          aria-selected={o === value}
          className={cn(
            "inline-flex h-9 items-center rounded-full px-3.5 transition-colors",
            o === value ? "bg-surface font-medium shadow-soft" : "text-muted hover:text-ink",
          )}
        >
          {render(o)}
        </Link>
      ))}
    </div>
  );
}

// ——— Form fields ———
const fieldBase =
  "w-full rounded-2xl border border-line bg-surface px-4 h-12 text-[15px] text-ink placeholder:text-muted/70 outline-none focus:border-accent transition-colors";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(fieldBase, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(fieldBase, "h-auto min-h-20 py-3", className)} {...props} />;
}

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="px-1 text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? <p className="px-1 text-sm text-negative">{error}</p> : hint ? <p className="px-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-2xl bg-rose-soft px-4 py-3 text-sm text-negative">
      {message}
    </p>
  );
}

// ——— Money ———
export function Money({
  minor,
  currency,
  tone = "auto",
  className,
  ...opts
}: {
  minor: number;
  currency: string;
  tone?: "auto" | "plain" | "positive" | "negative";
  className?: string;
} & FormatOptions) {
  const t = tone === "auto" ? (minor < 0 ? "negative" : "plain") : tone;
  return (
    <span
      className={cn(
        "tabular-nums whitespace-nowrap",
        t === "negative" && "text-negative",
        t === "positive" && "text-positive",
        className,
      )}
    >
      {formatMoney(minor, currency, opts)}
    </span>
  );
}

export function Dot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-2.5 shrink-0 rounded-full", className)} style={{ background: color }} />;
}

export function Progress({ value, tone = "calm" }: { value: number; tone?: "calm" | "watch" | "high" }) {
  const color = tone === "calm" ? "var(--accent)" : tone === "watch" ? "var(--warn)" : "var(--negative)";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
      <div
        className="h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none"
        style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }}
      />
    </div>
  );
}
