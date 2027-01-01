import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { RoomInvite } from "@/components/live-room/invite-page";
import { RoomExperience } from "@/components/rooms/room-experience";
import { LikesProvider } from "@/components/likes/likes-provider";
import {
  getRoomBySlug,
  getRoomPlayback,
  getRoomQueue,
} from "@/lib/rooms/queries";
import { whoIsHere } from "@/lib/live/store";
import { getRoomViewer } from "@/lib/rooms/viewer";
import { getCurrentProfile } from "@/lib/auth/profile";
import { listLikedIds } from "@/lib/likes/store";
import { getPlanForAccount } from "@/lib/billing/subscription";
import { listenerCapFor } from "@/lib/billing/plans";
import { getOrigin } from "@/lib/origin";
import { getOrCreateGuestViewer } from "@/lib/rooms/guest-session";
import { GuestSessionSync } from "@/components/rooms/guest-session-sync";

// A room is live state — always render fresh, never cache.
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const room = await getRoomBySlug(slug);
  if (!room) return { title: "Room" };
  if (room.ownerBusinessId || room.access === "private") return { title: room.name };
  // What a shared link looks like in WhatsApp and the like.
  const song = (await getRoomPlayback(room.id))?.track;
  const description = song ? `“${song.title}” is on right now. Come listen with us on Tazama.` : "Come listen with us on Tazama.";
  return { title: room.name, description, openGraph: { title: room.name, description, images: song?.thumbnailUrl ? [song.thumbnailUrl] : undefined } };
}

export default async function RoomPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const room = await getRoomBySlug(slug);
  if (!room) notFound();

  let viewer = await getRoomViewer();

  // Listeners' rooms live in the dashboard. This address is the one people
  // share, so someone without an account gets a look at what's on first.
  if (!room.ownerBusinessId) {
    if (viewer) redirect(`/dashboard/live/${room.slug}`);
    if (room.access === "private") redirect("/login");
    const [playback, here] = await Promise.all([getRoomPlayback(room.id), whoIsHere([room.id])]);
    return <RoomInvite room={room} song={playback?.track ?? null} here={here.get(room.id)?.length ?? 0} />;
  }

  // A branch is "unlisted, but shareable by direct link," so guests get in too.
  let isGuest = false;
  if (!viewer) {
    viewer = await getOrCreateGuestViewer();
    isGuest = true;
  }
  const isHost = room.hostId === viewer.id;

  // Personal likes are attributed to the signed-in user (null for demo/anon
  // guests, in which case hearts stay hidden in the room).
  const profile = await getCurrentProfile();
  const [hostPlan, initialPlayback, initialQueue, origin, likedIds] =
    await Promise.all([
      getPlanForAccount(room.hostId),
      getRoomPlayback(room.id),
      getRoomQueue(room.id, viewer.id),
      getOrigin(),
      profile ? listLikedIds(profile.id) : Promise.resolve<string[]>([]),
    ]);

  return (
    <LikesProvider initialLikedIds={likedIds} enabled={!!profile}>
      {isGuest && <GuestSessionSync />}
      <RoomExperience
        room={room}
        viewer={viewer}
        isHost={isHost}
        hostPlan={hostPlan}
        listenerCap={listenerCapFor(hostPlan)}
        initialPlayback={initialPlayback}
        initialQueue={initialQueue}
        origin={origin}
      />
    </LikesProvider>
  );
}
