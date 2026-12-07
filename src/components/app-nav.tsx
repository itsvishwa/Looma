"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Wallet, Plus, ListOrdered, Settings2, CalendarRange, Users } from "lucide-react";
import { cn } from "./ui";
import { LoomaSymbol } from "./logo";

const ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/accounts", label: "Accounts", icon: Wallet },
  { href: "/transactions", label: "Activity", icon: ListOrdered },
  { href: "/plan", label: "Plan", icon: CalendarRange },
  { href: "/people", label: "People", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings2 },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export function SideNav() {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1 px-4 py-6 md:flex">
      <Link href="/" className="mb-6 flex items-center gap-2.5 px-3">
        <span className="flex size-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
          <LoomaSymbol size={20} />
        </span>
        <span className="text-lg font-semibold tracking-tight">Looma</span>
      </Link>
      <Link
        href="/add"
        className="mb-4 flex h-11 items-center justify-center gap-2 rounded-full bg-accent text-[15px] font-medium text-accent-ink transition-opacity hover:opacity-90"
      >
        <Plus size={18} /> Add
      </Link>
      {ITEMS.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          className={cn(
            "flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] transition-colors",
            isActive(pathname, href) ? "bg-surface font-medium text-ink shadow-soft" : "text-muted hover:bg-surface/60 hover:text-ink",
          )}
        >
          <Icon size={18} strokeWidth={1.8} /> {label}
        </Link>
      ))}
    </aside>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  if (pathname === "/add") return null;
  // Phones: Settings lives behind the gear on top (see MobileSettingsLink); Plan takes its tab.
  const [a, b, c, d] = ITEMS;
  const item = ({ href, label, icon: Icon }: (typeof ITEMS)[number]) => (
    <Link
      key={href}
      href={href}
      className={cn(
        "flex flex-1 flex-col items-center gap-0.5 pt-2 text-[11px]",
        isActive(pathname, href) ? "text-ink" : "text-muted",
      )}
    >
      <Icon size={21} strokeWidth={isActive(pathname, href) ? 2.1 : 1.7} />
      {label}
    </Link>
  );
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 flex items-start border-t border-line bg-surface/90 backdrop-blur-md md:hidden"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 8px)", height: "calc(64px + env(safe-area-inset-bottom))" }}
    >
      {item(a)}
      {item(b)}
      <div className="flex flex-1 justify-center">
        <Link
          href="/add"
          aria-label="Add a transaction"
          className="-mt-5 flex size-14 items-center justify-center rounded-full bg-accent text-accent-ink shadow-lg transition-transform active:scale-95"
        >
          <Plus size={26} />
        </Link>
      </div>
      {item(c)}
      {item(d)}
    </nav>
  );
}

/** Phones only: a quiet gear in the top-right corner, since the bottom bar has no room for Settings. */
export function MobileSettingsLink() {
  const pathname = usePathname();
  // Only on Home, where the top-right corner is free.
  if (pathname !== "/") return null;
  return (
    <Link
      href="/settings"
      aria-label="Settings"
      className="absolute right-3 top-4 z-30 flex size-10 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-ink md:hidden"
    >
      <Settings2 size={20} strokeWidth={1.8} />
    </Link>
  );
}
