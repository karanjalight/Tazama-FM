import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { PlayButton } from "@/components/artists/play-button";
import { TrackRow } from "@/components/artists/track-row";
import { CharacterArt, TONES } from "@/components/social/character-art";
import { getCurrentProfile } from "@/lib/auth/profile";
import { chartRegion } from "@/lib/music/home";
import { makeBlend } from "@/lib/social/blend";
import { findPerson, getMe } from "@/lib/social/people";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Blend" };

export default async function BlendPage({ params }: { params: Promise<{ person: string }> }) {
  const viewer = await getCurrentProfile();
  if (!viewer) redirect("/login");
  const [person, me] = await Promise.all([findPerson(viewer.id, (await params).person), getMe(viewer)]);
  // Private listening stays out of it.
  if (!person || !me || person.you || person.youBlocked || !person.open) notFound();
  const { data } = (await createAdminClient()?.from("profiles").select("genre_preferences").eq("id", person.id).single()) ?? {};
  const region = chartRegion((await headers()).get("x-vercel-ip-country"));
  const { tracks, shared } = await makeBlend(viewer, { id: person.id, genrePreferences: (data?.genre_preferences as string[] | null) ?? [], activityPublic: true }, region);
  const [a, b] = [TONES[me.character.look.color], TONES[person.character.look.color]];
  const first = person.name.split(" ")[0];
  return (
    <div className="mx-auto max-w-3xl">
      <section className="overflow-hidden rounded-3xl text-center text-neutral-950" style={{ background: `linear-gradient(100deg, ${a.back} 20%, ${b.back} 80%)` }}>
        <div className="flex justify-center"><CharacterArt look={me.character.look} backdrop={false} dancing className="-mr-[6%] w-[45%] max-w-64" /><CharacterArt look={person.character.look} backdrop={false} dancing className="-ml-[6%] w-[45%] max-w-64" /></div>
        <div className="bg-white/45 p-5">
          <h1 className="text-3xl leading-none font-extrabold tracking-tight text-balance sm:text-4xl">You and {first}</h1>
          <p className="mt-2 text-sm">{[person.match && person.match.percent >= 20 && `${person.match.percent}% match`, shared.length > 0 && `${shared.length} ${shared.length === 1 ? "song" : "songs"} you both play`, `${tracks.length} songs for the two of you`].filter(Boolean).join(" · ")}</p>
        </div>
      </section>
      <div className="my-4 flex items-center gap-4"><PlayButton tracks={tracks} label="this blend" /><p className="text-sm text-muted-foreground">New every time you open it. <Link href={`/dashboard/people/${person.handle}`} className="font-semibold text-foreground hover:underline">See {first}’s profile</Link></p></div>
      <div>{tracks.map((t, i) => <TrackRow key={t.youtubeId} track={t} index={i} queue={tracks} />)}</div>
    </div>
  );
}
