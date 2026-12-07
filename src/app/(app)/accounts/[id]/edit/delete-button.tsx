"use client";

import { useState, useTransition } from "react";
import { deleteAccountAction } from "@/app/actions/accounts";
import { Button } from "@/components/ui";

export function DeleteAccountButton({ id }: { id: string }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">Delete for good?</span>
          <Button
            variant="danger"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const res = await deleteAccountAction(id);
                if (res?.error) setError(res.error);
              })
            }
          >
            Yes, delete
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            Keep it
          </Button>
        </div>
      ) : (
        <Button variant="ghost" className="self-start text-negative" onClick={() => setConfirming(true)}>
          Delete account
        </Button>
      )}
      {error && <p className="text-sm text-negative">{error}</p>}
    </div>
  );
}
