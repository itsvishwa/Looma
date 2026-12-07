import { LoomaLoader } from "@/components/loader";

export default function Loading() {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center">
      <LoomaLoader />
    </div>
  );
}
