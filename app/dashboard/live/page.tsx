import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Headphones } from "lucide-react";

import { CreateRoomButton } from "@/components/dashboard/create-room-button";
import { LiveRoomCard } from "@/components/rooms/live-room-card";
import { facesIn } from "@/lib/live/store";
import { getOrigin } from "@/lib/origin";
import { getLivePublicRooms, getMyRooms } from "@/lib/rooms/queries";
import type { RoomSummary } from "@/lib/rooms/types";
import { getRoomViewer } from "@/lib/rooms/viewer";

export const metadata: Metadata = { title: "Live" };

// Live rooms come and go — always show the current state.
export const dynamic = "force-dynamic";

export default async function LivePage() {
  const viewer = await getRoomViewer();
  if (!viewer) redirect("/login");

  const [origin, others, allMine] = await Promise.all([getOrigin(), getLivePublicRooms(viewer.id), getMyRooms(viewer.id)]);
  // A branch's room belongs to the business dashboard.
  const mine = allMine.filter((r) => !r.ownerBusinessId && r.isLive);
  const rooms = others.filter((r) => !r.ownerBusinessId);
  const faces = await facesIn(viewer.id, [...rooms, ...mine]);
  const busy = rooms.filter((r) => r.listenerCount > 0);
  const quiet = rooms.filter((r) => r.listenerCount === 0);
  const create = <CreateRoomButton accountType={viewer.accountType} currentPlan={viewer.plan} origin={origin} className="w-auto px-5" />;

  const shelf = (title: string, note: string, list: RoomSummary[]) => list.length > 0 && (
    <section className="space-y-3.5">
      <div><h2 className="text-2xl font-bold tracking-tight">{title}</h2><p className="mt-0.5 text-sm text-muted-foreground">{note}</p></div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-4">{list.map((r) => <LiveRoomCard key={r.id} room={r} faces={faces[r.id]} className="w-full" />)}</div>
    </section>
  );

  return (
    <div className="space-y-9">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Live</h1>
          <p className="mt-1.5 text-[15px] text-muted-foreground">Same song, same moment, with other people.</p>
        </div>
        {/* The top bar has this button on larger screens. */}
        <div className="md:hidden">{create}</div>
      </header>
      {shelf("Happening now", "One tap and you’re in", busy)}
      {shelf("Your rooms", "Open until you end them", mine)}
      {shelf("Quiet right now", "Walk in and the music starts", quiet)}
      {!rooms.length && !mine.length && (
        <div className="grid justify-items-center rounded-2xl bg-card px-6 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-foreground/8"><Headphones className="size-6" /></span>
          <h2 className="mt-4 text-xl font-bold">No one’s live right now</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">Start a room and bring your people. Everyone hears the same song, adds their own, and talks while it plays.</p>
          <div className="mt-5">{create}</div>
        </div>
      )}
    </div>
  );
}
