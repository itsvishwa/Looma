"use client";

import { useState } from "react";
import { Button } from "@/components/ui";

export function DeleteTxButton({ action }: { action: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button type="button" variant="ghost" className="self-start text-negative" onClick={() => setConfirming(true)}>
        Delete this transaction
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm">Delete for good?</span>
      <Button type="submit" formAction={action} variant="danger" className="h-9 px-4 text-sm">
        Yes, delete
      </Button>
      <Button type="button" variant="ghost" className="h-9 px-4 text-sm" onClick={() => setConfirming(false)}>
        Keep
      </Button>
    </div>
  );
}
