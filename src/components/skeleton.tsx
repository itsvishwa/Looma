import { cn } from "./ui";
import { TopProgress } from "./loader";

/** A soft placeholder block with a slow shimmer. Purely decorative. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton rounded-full", className)} />;
}

/** Wraps a skeleton screen: announces loading to screen readers and fades in after a beat. */
export function SkeletonScreen({ children, label = "Loading" }: { children: React.ReactNode; label?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="skeleton-screen">
      <span className="sr-only">{label}…</span>
      <TopProgress />
      {children}
    </div>
  );
}

export function SkeletonCard({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("rounded-xl2 bg-surface p-5 shadow-soft", className)}>{children}</div>;
}

/** A transaction-style row: round icon, two lines of text, amount. */
export function SkeletonRow({ wide = false }: { wide?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-2 py-2.5">
      <Skeleton className="size-10 shrink-0" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className={cn("h-3.5", wide ? "w-2/3" : "w-1/2")} />
        <Skeleton className="h-3 w-1/3" />
      </div>
      <Skeleton className="h-3.5 w-20" />
    </div>
  );
}

export function SkeletonTitle({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <div className="mb-6 flex flex-col gap-2.5">
      <Skeleton className="h-7 w-40" />
      {subtitle && <Skeleton className="h-4 w-60" />}
    </div>
  );
}
