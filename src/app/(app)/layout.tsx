import { requireOwner } from "@/lib/server/auth";
import { Suspense } from "react";
import { BottomNav, MobileSettingsLink, SideNav } from "@/components/app-nav";
import { SavedToast } from "@/components/saved-toast";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  await requireOwner();
  return (
    <div className="flex min-h-dvh">
      <SideNav />
      <main className="relative min-w-0 flex-1 px-4 pb-28 pt-6 sm:px-6 md:pb-12 md:pt-10">
        <MobileSettingsLink />
        <div className="mx-auto w-full max-w-3xl">{children}</div>
      </main>
      <BottomNav />
      <Suspense>
        <SavedToast />
      </Suspense>
    </div>
  );
}
