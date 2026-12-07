import { Skeleton, SkeletonCard, SkeletonRow, SkeletonScreen } from "@/components/skeleton";

/** Mirrors an account page: header + balance, details card, activity. */
export default function Loading() {
  return (
    <SkeletonScreen label="Loading account">
      <div className="mb-4 flex justify-between">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-14" />
      </div>
      <div className="mb-6 flex flex-col gap-3">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-7 w-48" />
        <Skeleton className="mt-3 h-3.5 w-16" />
        <Skeleton className="h-10 w-56" />
      </div>
      <SkeletonCard className="mb-6 flex flex-col gap-5">
        <Skeleton className="h-2" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </SkeletonCard>
      <Skeleton className="mb-3 ml-1 h-3 w-16" />
      <SkeletonCard className="p-2">
        <SkeletonRow wide />
        <SkeletonRow />
        <SkeletonRow wide />
      </SkeletonCard>
    </SkeletonScreen>
  );
}
