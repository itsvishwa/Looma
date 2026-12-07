"use client";

import { useState, useTransition } from "react";
import { deleteRecurringAction, setRecurringPausedAction } from "@/app/actions/recurring";
import { Button } from "@/components/ui";

export function RecurringControls({ id, paused }: { id: string; paused: boolean }) {
  const [pending, start] = useTransition();
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="soft" disabled={pending} onClick={() => start(() => setRecurringPausedAction(id, !paused))}>
        {paused ? "Resume" : "Pause"}
      </Button>
      {confirming ? (
        <>
          <Button type="button" variant="danger" disabled={pending} onClick={() => start(() => deleteRecurringAction(id))}>
            Yes, stop repeating
          </Button>
          <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
            Keep it
          </Button>
        </>
      ) : (
        <Button type="button" variant="ghost" onClick={() => setConfirming(true)}>
          Delete
        </Button>
      )}
      <p className="basis-full px-1 text-xs text-muted">Deleting stops future ones. Transactions already added stay in your history.</p>
    </div>
  );
}
