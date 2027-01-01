/**
 * Who an artist is, from Wikipedia: a short story and a photo. Wikipedia text
 * is CC BY-SA, so wherever it's shown the page must link `story_url`, and a
 * photo its `photo_page`. SERVER ONLY, best effort.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getGenre } from "@/lib/genres";
import { artistIndex, type Artist } from "./artist-index";
import { getCatalog, reloadCatalog } from "./catalog";
import { artistKey } from "./tidy";

const DAY = 86_400_000;
/** Wikipedia may gain a page for someone, so a miss isn't for ever. */
const RETRY = { found: 90 * DAY, missed: 21 * DAY };

export interface WikiPage {
  title: string;
  index?: number;
  description?: string;
  extract?: string;
  fullurl?: string;
  thumbnail?: { source: string };
  pageimage?: string;
}

const MUSIC = /\b(singer|rapper|musician|musical|band|vocalist|songwriter|disc jockey|dj|record producer|hip[- ]hop|girl group|boy group|duo|trio|recording artist|gospel artist|guitarist|saxophonist|trumpeter|composer|group|choir|ensemble)\b/i;
const AFRICA = /\b(Kenya|Tanzania|Uganda|Nigeria|Ghana|South Africa|Congo|Rwanda|Burundi|Ethiopia|Zambia|Zimbabwe|Malawi|Botswana|Angola|Mozambique|Cameroon|Senegal|Mali|Ivory Coast|Ivorian|Benin|Togo|Lesotho|Namibia|Africa|Swahili|Zanzibar|Eswatini|Somali|Sudan|Algeria|Morocc|Egypt)/i;

/** The page that is about this artist, or null when unsure. Exported for tests. */
export function choosePage(name: string, tags: string[], pages: WikiPage[]): WikiPage | null {
  const key = artistKey(name);
  const african = tags.some((t) => getGenre(t)?.regions?.some((r) => r === "kenya" || r === "africa"));
  for (const p of [...pages].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))) {
    const text = p.extract ?? "";
    const about = `${p.description ?? ""} ${text.slice(0, 400)}`;
    if (!text || /may refer to|^list of/i.test(`${text.slice(0, 200)} ${p.title}`) || !MUSIC.test(about)) continue;
    if (/\b(album|song|single|mixtape|EP|film|television|series|discography)\b/.test(p.description ?? "")) continue;
    // The page's title, or a stage name given in its opening lines.
    const titled = artistKey(p.title.replace(/\s*\(.*\)$/, "")) === key;
    const stage = [...text.slice(0, 500).matchAll(/(?:known|stage name|professionally|referred to)[^.,;]*?\bas\s+([^.,;()]{2,40}?)(?=\s+(?:is|was|and|or)\b|[.,;()])|stage name\s+([^.,;()]{2,40}?)(?=\s+(?:is|was)\b|[.,;()])/gi)].some((m) => artistKey(m[1] ?? m[2]) === key);
    if (!titled && !stage) continue;
    // A Kenyan artist can share a name with someone famous elsewhere.
    if (african && !AFRICA.test(`${p.description ?? ""} ${text}`)) continue;
    return p;
  }
  return null;
}

/** Whole sentences up to about `max` characters, without pronunciation notes. */
export function shorten(text: string, max = 900): string {
  const clean = text
    .replace(/\s*\((?:[^()]|\([^()]*\))*(?:pronunciation|pronounced|IPA|[ˈːɛəɔʁ])(?:[^()]|\([^()]*\))*\)/g, "")
    .replace(/\(\s*[;,]\s*/g, "(")
    .replace(/\s*\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
  let out = "";
  for (const { segment } of new Intl.Segmenter("en", { granularity: "sentence" }).segment(clean)) {
    if (out && out.length + segment.length > max) break;
    out += segment;
  }
  return out.trim().slice(0, max + 400);
}

/** Wikimedia asks callers to say who they are. */
const AGENT = `TazamaFM/1.0 (${process.env.NEXT_PUBLIC_SITE_URL ?? "music app"})`;

const ABOUT = {
  action: "query", format: "json", formatversion: "2",
  prop: "extracts|pageimages|description|info", inprop: "url", exintro: "1", explaintext: "1", exlimit: "20",
  piprop: "thumbnail|name", pithumbsize: "500", pilimit: "50", pilicense: "free",
};

/** Null when Wikipedia didn't give a proper answer, so nothing should be concluded. */
async function ask(params: Record<string, string>): Promise<WikiPage[] | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 2500 * attempt));
    try {
      const res = await fetch(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ ...ABOUT, ...params })}`, { headers: { "User-Agent": AGENT }, signal: AbortSignal.timeout(6000), cache: "no-store" });
      if (res.status === 429) continue;
      if (!res.ok) return null;
      const body = (await res.json()) as { error?: unknown; query?: { pages?: WikiPage[] } };
      return body.error ? null : (body.query?.pages ?? []);
    } catch {
      return null;
    }
  }
  return null;
}

type Who = Pick<Artist, "key" | "name" | "tags">;
const plain = (name: string) => name.replace(/["|#<>[\]{}]/g, " ").trim();

async function save(a: Who, page: WikiPage | null): Promise<void> {
  const file = page?.thumbnail && page.pageimage;
  const { error } = (await createAdminClient()?.from("artists").upsert({
    key: a.key,
    name: a.name,
    description: page?.description ?? null,
    story: page ? shorten(page.extract ?? "") : null,
    story_url: page?.fullurl ?? null,
    photo_url: file ? page.thumbnail!.source : null,
    photo_page: file ? `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}` : null,
    checked_at: new Date().toISOString(),
  })) ?? {};
  if (error) console.error("saving an artist failed", error.message);
}

/**
 * Look artists up and save what's found. All of them go in one request, by the
 * names their pages usually have; the few it misses are searched for singly.
 */
export async function learnAbout(artists: Who[], searches = 3): Promise<number> {
  const titles = artists.slice(0, 10).flatMap(({ name }) => ["", " (musician)", " (singer)", " (rapper)", " (band)"].map((s) => plain(name) + s));
  if (!titles.length) return 0;
  const pages = await ask({ titles: titles.join("|"), redirects: "1" });
  if (!pages) return 0;
  let learned = 0;
  const missed: Who[] = [];
  for (const a of artists.slice(0, 10)) {
    const page = choosePage(a.name, a.tags, pages);
    if (!page) missed.push(a);
    else {
      await save(a, page);
      learned++;
    }
  }
  for (const a of missed.slice(0, searches)) {
    const found = await ask({ generator: "search", gsrlimit: "5", gsrsearch: `${plain(a.name)} singer OR musician OR rapper OR band` });
    if (!found) break;
    await save(a, choosePage(a.name, a.tags, found));
    learned++;
  }
  return learned;
}

export function needsStory(a: Artist, now = Date.now()): boolean {
  return !a.facts || now - a.facts.checkedAt > (a.facts.story ? RETRY.found : RETRY.missed);
}

/** Learn about a few artists: the ones asked for, then the best known. */
export async function gatherStories(first: string[] = []): Promise<void> {
  const { data: mine } = (await createAdminClient()?.rpc("claim_refresh", { p_key: "stories", p_seconds: 60 })) ?? {};
  if (mine !== true) return;
  const { list, byKey } = artistIndex(await getCatalog());
  const wanted = [...new Set([...first.flatMap((k) => byKey.get(k) ?? []), ...list.slice(0, 800)])].filter((a) => needsStory(a));
  if (await learnAbout(wanted)) await reloadCatalog();
}
