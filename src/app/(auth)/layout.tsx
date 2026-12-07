export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <div className="fade-in w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <LoomaMark />
          <div>
            <p className="text-2xl font-semibold tracking-tight">Looma</p>
            <p className="text-sm text-muted">Calm, private money tracking</p>
          </div>
        </div>
        {children}
      </div>
    </main>
  );
}

function LoomaMark() {
  return (
    <svg width="52" height="52" viewBox="0 0 64 64" aria-hidden>
      <rect width="64" height="64" rx="18" fill="var(--accent-soft)" />
      <circle cx="32" cy="34" r="14" fill="none" stroke="var(--accent)" strokeWidth="4" />
      <path d="M18 34c6-8 22-8 28 0" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
