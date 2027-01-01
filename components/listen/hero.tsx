import { Cover } from "@/components/cover";
import { PlayButton } from "@/components/artists/play-button";
import type { Mood } from "@/lib/music/moods";
import type { Track } from "@/lib/tracks";
import { RefreshButton } from "./refresh-button";

/** Three covers fanned like records pulled from a crate. */
const FAN = [
  "z-30 translate-x-0 rotate-0",
  "z-20 translate-x-[38%] rotate-6 scale-90",
  "z-10 translate-x-[72%] rotate-12 scale-80",
];

/** The mix that opens the page: this listener, this hour, new every visit. */
export function Hero({ mood, tracks }: { mood: Mood; tracks: Track[] }) {
  const names = [...new Set(tracks.map((t) => t.artist).filter(Boolean))].slice(0, 3).join(", ");
  const [from, to] = mood.colors;
  return (
    <section
      aria-label="Your mix right now"
      className="relative isolate flex items-center gap-5 overflow-hidden rounded-2xl p-5 text-white sm:gap-8 sm:px-10 sm:py-8"
      style={{ background: `linear-gradient(115deg, ${from} 30%, ${to})` }}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white/85">{mood.line}</p>
        <h2 className="mt-1.5 max-w-[15ch] text-3xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-5xl">{mood.title}</h2>
        {names && <p className="mt-3 line-clamp-2 max-w-md text-sm text-white/85 sm:text-base">{names} and more, picked for you</p>}
        <div className="mt-5 flex items-center gap-3 sm:mt-6">
          <PlayButton tracks={tracks} size="lg" label="your mix" className="shadow-black/30" />
          <RefreshButton label="New mix" className="h-11 bg-black/25 px-5 text-white hover:bg-black/40" />
        </div>
      </div>
      <div aria-hidden="true" className="relative mr-[7%] hidden w-44 shrink-0 min-[480px]:block md:w-48 lg:mr-[12%] lg:w-56">
        <div className="aspect-square" />
        {tracks.slice(0, 3).map((t, i) => (
          <Cover key={t.id} title={t.title} src={t.thumbnailUrl ?? undefined} sizes="256px" priority={i === 0} className={`absolute inset-0 rounded-lg shadow-2xl shadow-black/40 ${FAN[i]}`} />
        ))}
      </div>
    </section>
  );
}
