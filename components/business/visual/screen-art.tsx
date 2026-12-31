import { cn } from "@/lib/utils";

/** A tilted TV with whatever should be on it: an ad, a cover, a poster. */
export function ScreenArt({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rotate-[-5deg] rounded-[1.4rem] bg-neutral-950 p-[2.2%] shadow-[0_30px_60px_rgb(0_0_0/0.45)]", className)}>
      <div className="aspect-video overflow-hidden rounded-xl bg-neutral-900">{children}</div>
    </div>
  );
}
