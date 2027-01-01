/** Everyone on Tazama, as seen by one viewer. SERVER ONLY. */
import { cache } from "react";

import { createAdminClient } from "@/lib/supabase/admin";
import { buildCharacter, levelOf, matchMinds, mindFromPicks, type Character, type Mind } from "./character";
import { refreshMind } from "./mind";
import { isUuid, readSong } from "./song";
import type { Face, Person, Story } from "./types";

const LIVE = 6 * 60_000;

interface Row {
  id: string; name: string; handle: string | null; bio: string; look: unknown; anthem: unknown; avatar: string | null; genres: string[];
  open: boolean; mind: Mind | null; mindAt: string | null; points: number; followers: number; following: number; posts: number;
  followed: boolean; followsYou: boolean; youBlocked: boolean; blockedYou: boolean;
  last: { youtubeId: string; title: string; artist: string | null; at: string } | null;
}

/** The viewer's profile, as far as this layer needs it. */
export interface Viewer { id: string; genrePreferences: string[]; activityPublic: boolean }

async function rows(viewer: string, ids: string[]): Promise<Row[]> {
  const list = [...new Set(ids.filter(isUuid))];
  if (!list.length) return [];
  const { data, error } = (await createAdminClient()?.rpc("social_people", { p_viewer: viewer, p_ids: list })) ?? {};
  if (error) console.error("reading people failed", error.message);
  return (data as Row[] | null) ?? [];
}

const mindOf = (r: Row): Mind => (r.mind?.genres?.length ? r.mind : mindFromPicks(r.genres));

function toPerson(r: Row, viewer: string, mine: Mind | null): Person {
  const mind = mindOf(r);
  const song = r.last && readSong(r.last);
  return {
    id: r.id,
    name: r.name || "Tazama listener",
    handle: r.handle ?? r.id,
    bio: r.bio,
    character: buildCharacter(mind, r.id, r.look),
    level: levelOf(r.points).level,
    points: r.points,
    followers: r.followers, following: r.following, posts: r.posts,
    followed: r.followed, followsYou: r.followsYou, youBlocked: r.youBlocked,
    open: r.open,
    last: song ? { ...song, at: r.last!.at, live: Date.now() - Date.parse(r.last!.at) < LIVE } : null,
    anthem: readSong(r.anthem),
    match: r.id === viewer || !mine ? null : matchMinds(mine, mind),
    you: r.id === viewer,
  };
}

/** These people, in the order asked for. Anyone who has blocked the viewer is left out. */
export async function getPeople(viewer: string, ids: string[], keepBlocked = false): Promise<Map<string, Person>> {
  const all = await rows(viewer, [viewer, ...ids]);
  const me = all.find((r) => r.id === viewer);
  const mine = me ? mindOf(me) : null;
  return new Map(all.filter((r) => !r.blockedYou && (keepBlocked || !r.youBlocked)).map((r) => [r.id, toPerson(r, viewer, mine)]));
}

export const toFace = ({ id, name, handle, character, level, last }: Person): Face => ({ id, name, handle, character, level, last });

/** By id or @handle. */
export async function findPerson(viewer: string, key: string): Promise<Person | null> {
  let id = key;
  if (!isUuid(key)) {
    if (!/^[a-z0-9_]{3,30}$/.test(key)) return null;
    const { data } = (await createAdminClient()?.from("profiles").select("id").eq("handle", key).maybeSingle()) ?? {};
    if (!data) return null;
    id = data.id as string;
  }
  return (await getPeople(viewer, [id], true)).get(id) ?? null;
}

const meById = cache(async (id: string) => {
  const [me] = await rows(id, [id]);
  // The first visit works the character out on the spot, so it doesn't change face on the second.
  if (me && !me.mindAt) await refreshPeople([id], 1).catch((e: unknown) => console.error("working out a character failed", e));
  return (await getPeople(id, [])).get(id) ?? null;
});
/** The viewer as others see them. Read once per request. */
export const getMe = (viewer: Pick<Viewer, "id">): Promise<Person | null> => meById(viewer.id);

/** The viewer, with the look their music alone would give them. */
export async function getMyLook(viewer: Viewer): Promise<{ me: Person; natural: Character; custom: boolean } | null> {
  const [me, row] = [await getMe(viewer), (await rows(viewer.id, [viewer.id]))[0]];
  return me && row ? { me, natural: buildCharacter(mindOf(row), row.id), custom: row.look !== null } : null;
}

/** Bring saved characters up to date, a few at a time. Run after the page is sent. */
export async function refreshPeople(ids: string[], most = 6): Promise<void> {
  const admin = createAdminClient();
  const list = [...new Set(ids.filter(isUuid))].slice(0, 60);
  if (!admin || !list.length) return;
  const [{ data: people }, { data: saved }] = await Promise.all([
    admin.from("profiles").select("id, genre_preferences, activity_public").in("id", list),
    admin.from("music_characters").select("user_id, computed_at").in("user_id", list),
  ]);
  const at = new Map((saved ?? []).map((s) => [s.user_id as string, s.computed_at as string]));
  const due = (people ?? []).sort((a, b) => (at.get(a.id) ?? "").localeCompare(at.get(b.id) ?? "")).slice(0, most);
  for (const p of due) await refreshMind(p.id as string, (p.genre_preferences as string[] | null) ?? [], p.activity_public !== false, at.get(p.id as string) ?? null);
}

/** People worth meeting: closest taste first, then the ones with something to show. */
export async function suggestPeople(viewer: string, limit = 24): Promise<Person[]> {
  const admin = createAdminClient();
  if (!admin) return [];
  // Businesses have their own dashboard; this is for listeners.
  const { data } = await admin.from("profiles").select("id").eq("account_type", "individual").eq("onboarding_complete", true).neq("full_name", "").neq("id", viewer)
    .order("created_at", { ascending: false }).limit(200);
  const ids = (data ?? []).map((p) => p.id as string);
  const people = [...(await getPeople(viewer, ids)).values()].filter((p) => !p.you && !p.followed);
  const worth = (p: Person) => (p.match?.percent ?? 0) + (p.match?.artists.length ?? 0) * 6 + (p.last ? 15 : 0) + Math.min(15, p.posts * 5) + (p.followsYou ? 25 : 0) + Math.min(10, p.followers);
  return people.sort((a, b) => worth(b) - worth(a)).slice(0, limit);
}

export async function searchPeople(viewer: string, query: string, limit = 20): Promise<Person[]> {
  const q = query.trim().replace(/^@/, "").replace(/[%_\\,()."*]/g, " ").trim().slice(0, 40);
  const admin = createAdminClient();
  if (!admin || q.length < 2) return [];
  const { data } = await admin.from("profiles").select("id").eq("onboarding_complete", true).neq("full_name", "").neq("id", viewer)
    .or(`full_name.ilike.%${q}%,handle.ilike.%${q.replace(/\s+/g, "_")}%`).limit(limit * 2);
  const people = [...(await getPeople(viewer, (data ?? []).map((p) => p.id as string))).values()].filter((p) => !p.you);
  return people.sort((a, b) => Number(b.followed) - Number(a.followed) || b.followers - a.followers).slice(0, limit);
}

export async function listFollows(viewer: string, userId: string, which: "followers" | "following"): Promise<Person[]> {
  const admin = createAdminClient();
  if (!admin || !isUuid(userId)) return [];
  const [want, by] = which === "followers" ? ["follower_id", "followee_id"] : ["followee_id", "follower_id"];
  const { data } = await admin.from("user_follows").select(want).eq(by, userId).order("created_at", { ascending: false }).limit(200);
  const ids = ((data ?? []) as unknown as Record<string, string>[]).map((r) => r[want]);
  const people = await getPeople(viewer, ids);
  return ids.flatMap((id) => people.get(id) ?? []);
}

/** What people have been playing today, as stories. */
export async function getStories(viewer: string): Promise<Story[]> {
  const { data, error } = (await createAdminClient()?.rpc("social_stories", { p_viewer: viewer })) ?? {};
  if (error) console.error("reading stories failed", error.message);
  const list = (data ?? []) as { id: string; at: string; followed: boolean; songs: { youtubeId: string; title: string; artist: string | null; at: string; times: number }[] }[];
  const people = await getPeople(viewer, list.map((s) => s.id));
  return list.flatMap((s) => {
    const person = people.get(s.id);
    const songs = s.songs.flatMap((t) => { const song = readSong(t); return song ? [{ ...song, at: t.at, times: t.times }] : []; });
    return person && songs.length ? [{ person: toFace(person), followed: s.followed, you: person.you, at: s.at, live: Date.now() - Date.parse(s.at) < LIVE, songs }] : [];
  });
}

export interface Ranked { person: Person; points: number; place: number }

export async function getRanking(viewer: string, range: "week" | "all", friends: boolean): Promise<Ranked[]> {
  const since = range === "week" ? new Date(Date.now() - 7 * 86_400_000).toISOString() : "2000-01-01";
  const { data, error } = (await createAdminClient()?.rpc("social_ranking", { p_viewer: viewer, p_since: since, p_friends: friends })) ?? {};
  if (error) console.error("reading the ranking failed", error.message);
  const list = (data ?? []) as { user_id: string; points: number }[];
  const people = await getPeople(viewer, list.map((r) => r.user_id));
  return list.flatMap((r) => people.get(r.user_id) ? [{ person: people.get(r.user_id)!, points: Number(r.points) }] : []).map((r, i) => ({ ...r, place: i + 1 }));
}
