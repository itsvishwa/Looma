import { Skeleton, SkeletonCard, SkeletonRow, SkeletonScreen, SkeletonTitle } from "@/components/skeleton";

/** Mirrors a person page: back link, name, balance card, history. */
export default function Loading() {
  return (
    <SkeletonScreen label="Loading">
      <Skeleton className="mb-4 h-4 w-20" />
      <SkeletonTitle subtitle={false} />
      <SkeletonCard className="mt-8 flex flex-col gap-4">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-10 w-52" />
        <div className="flex gap-2">
          <Skeleton className="h-11 w-28" />
          <Skeleton className="h-11 w-32" />
        </div>
      </SkeletonCard>
      <Skeleton className="mb-3 ml-1 mt-8 h-3 w-16" />
      <SkeletonCard className="p-2">
        <SkeletonRow wide />
        <SkeletonRow />
      </SkeletonCard>
    </SkeletonScreen>
  );
}
