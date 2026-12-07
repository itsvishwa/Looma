import { LoomaLoader } from "@/components/loader";

export default function Loading() {
  return (
    <div className="flex justify-center py-10">
      <LoomaLoader size={40} />
    </div>
  );
}
