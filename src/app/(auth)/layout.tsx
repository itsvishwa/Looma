import { LoomaSymbol } from "@/components/logo";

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
    <span className="flex size-16 items-center justify-center rounded-[20px] bg-accent-soft text-accent">
      <LoomaSymbol size={36} />
    </span>
  );
}
