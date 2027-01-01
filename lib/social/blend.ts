/** One playlist two people would both enjoy. SERVER ONLY. */
import { getListener, type Listener } from "@/lib/music/listener";
import { FOR_YOU, pick, rank } from "@/lib/music/rank";
import type { Track } from "@/lib/tracks";
import type { Viewer } from "./people";

export interface Blend { tracks: Track[]; shared: Track[] }

export async function makeBlend(a: Viewer, b: Viewer, region: string): Promise<Blend> {
  const seed = crypto.randomUUID();
  const load = (v: Viewer) => getListener(v.id, v.genrePreferences, { region, seed });
  const [x, y] = await Promise.all([load(a), load(b)]);
  const songs = x.catalog.songs.filter((s) => s.kind === "song");
  // Someone's place on a list, from 1 at the top to 0 at the bottom.
  const places = (l: Listener) => { const r = rank(songs, l, FOR_YOU); return new Map(r.map((s, i) => [s.song.track.youtubeId, 1 - i / r.length])); };
  const [px, py] = [places(x), places(y)];
  // Good for both beats perfect for one.
  const both = songs.map((song) => {
    const [m, n] = [px.get(song.track.youtubeId) ?? 0, py.get(song.track.youtubeId) ?? 0];
    return { song, score: Math.min(m, n) * 0.8 + Math.max(m, n) * 0.2 };
  }).sort((m, n) => n.score - m.score);
  const shared = [...x.taste.heard.keys()].filter((id) => y.taste.heard.has(id) && !x.taste.rejected.has(id) && !y.taste.rejected.has(id)).flatMap((id) => x.catalog.byId.get(id)?.track ?? []);
  const lead = shared.slice(0, 6);
  const rest = pick(both, 40, 2, 0).map((s) => s.track).filter((t) => !lead.some((l) => l.youtubeId === t.youtubeId));
  return { tracks: [...lead, ...rest].slice(0, 30), shared };
}
