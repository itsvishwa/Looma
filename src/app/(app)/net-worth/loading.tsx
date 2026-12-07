import { Skeleton, SkeletonCard, SkeletonScreen, SkeletonTitle } from "@/components/skeleton";

/** Mirrors a chart page: back link, header, the chart card, a list below. */
export default function Loading() {
  return (
    <SkeletonScreen label="Loading net worth">
      <Skeleton className="mb-4 h-4 w-20" />
      <SkeletonTitle />
      <SkeletonCard className="mt-8 flex flex-col gap-4">
        <div className="flex items-end justify-between gap-3">
          <div className="flex flex-col gap-2.5">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-10 w-56" />
          </div>
          <Skeleton className="h-11 w-48" />
        </div>
        <Skeleton className="h-[220px] rounded-2xl" />
      </SkeletonCard>
      <Skeleton className="mb-3 ml-1 mt-8 h-3 w-24" />
      <SkeletonCard className="flex flex-col gap-3">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </SkeletonCard>
    </SkeletonScreen>
  );
}
