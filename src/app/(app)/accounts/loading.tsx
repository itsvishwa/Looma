import { Skeleton, SkeletonCard, SkeletonScreen, SkeletonTitle } from "@/components/skeleton";

/** Mirrors the accounts list: grouped cards of accounts. */
export default function Loading() {
  return (
    <SkeletonScreen label="Loading accounts">
      <SkeletonTitle />
      <div className="flex flex-col gap-8">
        {[3, 2].map((rows, g) => (
          <section key={g} className="flex flex-col gap-3">
            <div className="flex justify-between px-1">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-3 w-20" />
            </div>
            <SkeletonCard className="flex flex-col p-2">
              {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-3 py-3">
                  <Skeleton className="size-3 shrink-0" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton className="h-3.5 w-36" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-4 w-24" />
                </div>
              ))}
            </SkeletonCard>
          </section>
        ))}
      </div>
    </SkeletonScreen>
  );
}
