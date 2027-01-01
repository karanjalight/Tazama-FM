import Image from "next/image";
import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { Cover } from "@/components/cover";
import type { Room, RoomTrack } from "@/lib/rooms/types";

/** Where a shared room link lands someone who isn't signed in yet. */
export function RoomInvite({ room, song, here }: { room: Room; song: RoomTrack | null; here: number }) {
  return (
    <main className="dark relative isolate grid min-h-svh place-items-center overflow-hidden bg-neutral-950 px-6 py-10 text-white">
      {song?.thumbnailUrl && <Image src={song.thumbnailUrl} alt="" fill sizes="100vw" className="-z-10 scale-125 object-cover opacity-45 blur-3xl" />}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-black/50" />
      <div className="w-full max-w-sm text-center">
        <Link href="/" aria-label="Tazama" className="inline-block"><Logo /></Link>
        {song && <Cover title={song.title} src={song.thumbnailUrl ?? undefined} sizes="256px" className="mx-auto mt-8 w-56 rounded-2xl shadow-2xl" />}
        {song && <p className="mt-5 truncate text-sm text-white/75">{here > 0 ? "On right now: " : ""}<b className="font-semibold text-white">{song.title}</b>{song.artist && ` by ${song.artist}`}</p>}
        <h1 className="mt-3 text-4xl leading-tight font-extrabold tracking-tight text-balance">{room.name}</h1>
        <p className="mt-2 text-white/80">{here > 0 ? `${here} ${here === 1 ? "person is" : "people are"} listening together. ` : ""}Hear the same song at the same moment, ask for yours, and say hi.</p>
        <Link href={room.isLive ? `/dashboard/live/${room.slug}` : "/login"} prefetch={false} className="mt-7 grid h-13 place-items-center rounded-full bg-white text-base font-bold text-black transition active:scale-95">Log in and listen</Link>
        <p className="mt-4 text-sm text-white/75">New here? <Link href={`/signup?room=${room.slug}`} className="font-semibold text-white underline underline-offset-4">Make a free account</Link></p>
      </div>
    </main>
  );
}
