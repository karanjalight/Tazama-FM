import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

/** White pill button for use on the hero's colour. */
export const heroButton = cn(buttonVariants({ size: "xl" }), "h-11 bg-white px-6 text-sm text-neutral-950 hover:bg-white/90");

/** The big colour block at the top of an overview. `art` fills the right side. */
export function HeroPanel({
  eyebrow,
  title,
  text,
  meta,
  action,
  art,
}: {
  eyebrow: string;
  title: string;
  text: React.ReactNode;
  meta?: React.ReactNode;
  action?: React.ReactNode;
  art: React.ReactNode;
}) {
  return (
    <header className="@container relative isolate overflow-hidden rounded-[2rem] bg-[linear-gradient(105deg,#c93c14_0%,#d9481c_45%,#f98a48_100%)] text-white">
      <div aria-hidden="true" className="absolute -top-1/3 -right-24 -z-10 size-[34rem] rounded-full bg-white/10" />
      <div aria-hidden="true" className="absolute -right-6 -bottom-1/2 -z-10 size-[26rem] rounded-full bg-white/12" />
      <div className="flex flex-col @2xl:min-h-88 @2xl:flex-row">
        <div className="relative z-10 flex min-w-0 flex-col p-7 @2xl:w-[54%] @2xl:p-10">
          <p className="truncate text-xs font-semibold tracking-[0.14em] uppercase">{eyebrow}</p>
          <h1 className="mt-5 text-4xl leading-[1.02] font-bold tracking-tight text-balance @2xl:mt-7 @4xl:text-[3.25rem]">{title}</h1>
          <div className="mt-4 max-w-sm text-[15px] leading-relaxed text-pretty">{text}</div>
          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-4 @2xl:mt-auto @2xl:pt-8">
            {action}
            {meta && <div className="flex items-center gap-2 text-sm font-medium">{meta}</div>}
          </div>
        </div>
        <div aria-hidden="true" className="relative h-52 @2xl:absolute @2xl:inset-y-0 @2xl:right-0 @2xl:h-auto @2xl:w-[48%]">{art}</div>
      </div>
    </header>
  );
}
