import { Skeleton, SkeletonCard, SkeletonRow, SkeletonScreen, SkeletonTitle } from "@/components/skeleton";

/** Mirrors Activity: search, filters, and a date-grouped list. */
export default function Loading() {
  return (
    <SkeletonScreen label="Loading activity">
      <SkeletonTitle />
      <div className="mb-5 flex flex-col gap-2">
        <Skeleton className="h-12 rounded-2xl" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-10 rounded-2xl" />
          ))}
        </div>
      </div>
      <SkeletonCard className="flex flex-col gap-4 p-2">
        {[3, 2].map((rows, g) => (
          <div key={g}>
            <Skeleton className="mx-2 mb-2 mt-2 h-3 w-20" />
            {Array.from({ length: rows }).map((_, i) => (
              <SkeletonRow key={i} wide={i % 2 === 0} />
            ))}
          </div>
        ))}
      </SkeletonCard>
    </SkeletonScreen>
  );
}
