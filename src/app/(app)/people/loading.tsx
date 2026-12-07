import { Skeleton, SkeletonCard, SkeletonRow, SkeletonScreen, SkeletonTitle } from "@/components/skeleton";

/** Mirrors the people page: header, two totals, the list. */
export default function Loading() {
  return (
    <SkeletonScreen label="Loading people">
      <SkeletonTitle />
      <div className="mt-8 grid grid-cols-2 gap-3">
        {[0, 1].map((i) => (
          <SkeletonCard key={i} className="flex flex-col gap-2.5 p-4">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-6 w-28" />
          </SkeletonCard>
        ))}
      </div>
      <SkeletonCard className="mt-3 p-2">
        <SkeletonRow wide />
        <SkeletonRow />
        <SkeletonRow wide />
      </SkeletonCard>
    </SkeletonScreen>
  );
}
