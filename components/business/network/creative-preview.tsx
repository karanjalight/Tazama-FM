import { Music } from "lucide-react";

import type { NetworkCreative } from "@/lib/network/queries";
import { cn } from "@/lib/utils";

/** The ad itself: images and video as they'll look on screen. */
export function CreativePreview({ creative, className, controls }: { creative: NetworkCreative | null; className?: string; controls?: boolean }) {
  const box = cn("aspect-video overflow-hidden rounded-xl border border-border bg-black", className);
  if (creative?.url && creative.contentType === "image") {
    // eslint-disable-next-line @next/next/no-img-element -- uploaded file at an unknown size
    return <img src={creative.url} alt={creative.title} className={cn(box, "object-contain")} />;
  }
  if (creative?.url && creative.contentType === "video") {
    return <video src={creative.url} controls={controls} muted playsInline preload="metadata" aria-label={creative.title} className={cn(box, "object-contain")} />;
  }
  return (
    <div className={cn(box, "grid place-items-center gap-2 bg-muted p-2 text-muted-foreground")}>
      {creative?.contentType === "audio" ? <Music className="size-5" /> : <span className="text-xs">Ad removed</span>}
      {controls && creative?.url && <audio src={creative.url} controls className="w-full" />}
    </div>
  );
}
