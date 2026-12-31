"use client";

import * as React from "react";
import { toast } from "sonner";

import { setNetworkCampaignStatus } from "@/app/business/campaigns/actions";
import { Button } from "@/components/ui/button";

/** Pause, resume, end. Ending can't be undone, so it asks once more. */
export function CampaignControls({ id, paused }: { id: string; paused: boolean }) {
  const [confirming, setConfirming] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const set = (status: "active" | "paused" | "completed") =>
    startTransition(async () => {
      const result = await setNetworkCampaignStatus({ id, status });
      setConfirming(false);
      if (!result.ok) toast.error(result.error);
    });

  if (confirming) {
    return (
      <div className="flex gap-2">
        <Button variant="outline" size="lg" onClick={() => setConfirming(false)}>Keep it running</Button>
        <Button variant="destructive" size="lg" disabled={pending} onClick={() => set("completed")}>End for good</Button>
      </div>
    );
  }
  return (
    <div className="flex gap-2">
      <Button variant="outline" size="lg" disabled={pending} onClick={() => set(paused ? "active" : "paused")}>{paused ? "Resume" : "Pause"}</Button>
      <Button variant="ghost" size="lg" onClick={() => setConfirming(true)}>End campaign</Button>
    </div>
  );
}
