import { Skeleton, SkeletonCard, SkeletonRow, SkeletonScreen } from "@/components/skeleton";

/** Mirrors the dashboard: greeting, net worth, two tiles, coming up, this month, recent. */
export default function Loading() {
  return (
    <SkeletonScreen label="Loading your overview">
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-7 w-52" />
        </div>
        <SkeletonCard className="flex flex-col gap-4 p-6">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-64" />
          <div className="flex gap-6">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3.5 w-32" />
          </div>
        </SkeletonCard>
        <div className="grid grid-cols-2 gap-3">
          {[0, 1].map((i) => (
            <SkeletonCard key={i} className="flex flex-col gap-3 p-4">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-6 w-32" />
            </SkeletonCard>
          ))}
        </div>
        <section className="flex flex-col gap-3">
          <Skeleton className="ml-1 h-3 w-24" />
          <SkeletonCard className="p-2">
            <SkeletonRow />
          </SkeletonCard>
        </section>
        <section className="flex flex-col gap-3">
          <Skeleton className="ml-1 h-3 w-28" />
          <SkeletonCard className="flex flex-col gap-5">
            <div className="grid grid-cols-2 gap-4">
              {[0, 1].map((i) => (
                <div key={i} className="flex flex-col gap-2.5">
                  <Skeleton className="h-3.5 w-16" />
                  <Skeleton className="h-6 w-28" />
                </div>
              ))}
            </div>
            {[90, 60, 35].map((w) => (
              <div key={w} className="flex flex-col gap-2">
                <div className="flex justify-between">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-3.5 w-24" />
                </div>
                <div className="h-2 rounded-full bg-surface-2">
                  <div className="h-full" style={{ width: `${w}%` }}>
                    <Skeleton className="h-full" />
                  </div>
                </div>
              </div>
            ))}
          </SkeletonCard>
        </section>
        <section className="flex flex-col gap-3">
          <Skeleton className="ml-1 h-3 w-16" />
          <SkeletonCard className="p-2">
            <SkeletonRow wide />
            <SkeletonRow />
            <SkeletonRow wide />
            <SkeletonRow />
          </SkeletonCard>
        </section>
      </div>
    </SkeletonScreen>
  );
}
