/** The shape of a room, there the moment a card is tapped. */
export default function Loading() {
  return (
    <div role="status" aria-label="Opening the room" className="@container h-[calc(100svh-7.5rem)] md:h-[calc(100svh-10rem)]">
      <div className="flex h-full animate-pulse flex-col @4xl:flex-row">
        <div className="@4xl:flex-1">
          <div className="h-14 bg-neutral-950 @4xl:h-16" />
          <div className="flex h-64 gap-4 bg-neutral-900 p-4 @4xl:h-100 @4xl:p-7">
            <span className="size-22 rounded-lg bg-white/10 @4xl:size-52" />
            <span className="flex-1 space-y-2.5 pt-2 @4xl:pt-28"><span className="block h-4 w-24 rounded-full bg-white/10" /><span className="block h-6 w-3/4 rounded-full bg-white/10" /><span className="block h-4 w-1/3 rounded-full bg-white/10" /></span>
          </div>
        </div>
        <div className="flex-1 space-y-4 border-border p-4 @4xl:w-96 @4xl:flex-none @4xl:border-l">
          {[60, 40, 75].map((w) => <span key={w} className="flex gap-3"><span className="size-9 rounded-full bg-foreground/8" /><span className="mt-2 h-4 rounded-full bg-foreground/8" style={{ width: `${w}%` }} /></span>)}
        </div>
      </div>
    </div>
  );
}
