import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { formatMoney, type FormatOptions } from "@/lib/money";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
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

// ——— Surfaces ———
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-xl2 bg-surface p-5 shadow-soft", className)} {...props} />;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between px-1">
      <h2 className="text-[13px] font-semibold uppercase tracking-wider text-muted">{children}</h2>
      {action}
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

export function Notice({ tone = "calm", children }: { tone?: "calm" | "warn"; children: ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-2xl px-4 py-3 text-sm",
        tone === "warn" ? "bg-warn-soft text-ink" : "bg-accent-soft text-ink",
      )}
    >
      {children}
    </div>
  );
}

// ——— Form fields ———
const fieldBase =
  "w-full rounded-2xl border border-line bg-surface px-4 h-12 text-[15px] text-ink placeholder:text-muted/70 outline-none focus:border-accent transition-colors";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(fieldBase, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(fieldBase, "pr-3", className)} {...props} />;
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
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }}
      />
    </div>
  );
}
