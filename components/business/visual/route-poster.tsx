import { MatatuArt } from "@/components/business/visual/matatu-art";
import { posterGradient } from "@/lib/poster-colors";
import { cn } from "@/lib/utils";

/** Square artwork for a vehicle, made from its route. Decorative: the name sits beside it. */
export function RoutePoster({ code, small, className }: { code: string | null; small?: boolean; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("@container relative aspect-square overflow-hidden text-white", small ? "rounded-xl" : "rounded-3xl", className)}
      style={{ background: posterGradient(code ?? "none") }}
    >
      <div className="absolute -right-[18%] -bottom-[30%] size-[95%] rounded-full bg-white/12" />
      <div className="absolute -right-[2%] -bottom-[14%] size-[62%] rounded-full bg-white/12" />
      {small ? (
        <span className="absolute inset-0 grid place-items-center font-mono text-sm font-bold">{code?.slice(0, 4) ?? "–"}</span>
      ) : (
        <>
          <span className="absolute top-[7%] left-[8%] text-[30cqw] leading-none font-extrabold tracking-tighter">{code?.slice(0, 5) ?? "–"}</span>
          <MatatuArt className="absolute bottom-[7%] -left-[8%] w-[100%]" />
        </>
      )}
    </div>
  );
}
