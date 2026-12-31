import { MatatuArt } from "@/components/business/visual/matatu-art";
import { cn } from "@/lib/utils";

/** Poster colours, dark enough at the top for white lettering. */
const FIELDS = [
  ["#c93c14", "#f5803e"],
  ["#1553b6", "#3d9be9"],
  ["#0e6b4f", "#35b07c"],
  ["#6b2bb0", "#b26be0"],
  ["#a81e4d", "#ee6b86"],
  ["#8a5200", "#e3a02c"],
] as const;

/** The same route always gets the same colour. */
function fieldFor(key: string) {
  let hash = 0;
  for (const c of key) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return FIELDS[hash % FIELDS.length];
}

/** Square artwork for a vehicle, made from its route. Decorative: the name sits beside it. */
export function RoutePoster({ code, small, className }: { code: string | null; small?: boolean; className?: string }) {
  const [from, to] = fieldFor(code ?? "none");
  return (
    <div
      aria-hidden="true"
      className={cn("@container relative aspect-square overflow-hidden text-white", small ? "rounded-xl" : "rounded-3xl", className)}
      style={{ background: `linear-gradient(160deg, ${from} 30%, ${to})` }}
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
