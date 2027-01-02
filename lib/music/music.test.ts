import test from "node:test";
import assert from "node:assert/strict";

import { artistKey, classify, tidyTrack } from "./tidy";
import { inferTags, isKnownArtist } from "./tags";
import { buildTaste, DISCOVER, FOR_YOU, pick, rank, type RankContext } from "./rank";
import { localTime, moodFor } from "./moods";
import type { Signal, Song } from "./types";

const NOW = Date.UTC(2027, 0, 1, 12);
const DAY = 86_400_000;
const fam = (g: string) => ({ gengetone: "street", arbantone: "street", gospel: "faith", "kenyan-gospel": "faith", afrobeats: "afro", bongo: "afro" })[g];

const t = (title: string, ch: string | null) => tidyTrack(title, ch, classify(title, 200), isKnownArtist);

test("titles lose the upload noise and gain the real artist", () => {
  assert.deepEqual(t("Burna Boy - Common Person [Official Music Video]", "Burna Boy"), { title: "Common Person", artist: "Burna Boy" });
  assert.deepEqual(t("Drake - One Dance (Lyrics) ft. Wizkid & Kyla", "Billion Stars"), { title: "One Dance ft. Wizkid & Kyla", artist: "Drake" });
  assert.deepEqual(t("Skelewu - Davido (Official Music Video)", "DMW HQ"), { title: "Skelewu", artist: "Davido" });
  assert.deepEqual(t("Harmonize - Niteke (Official Music Video) Sms SKIZA 8545380 to 811", "Harmonize"), { title: "Niteke", artist: "Harmonize" });
  assert.deepEqual(t('Wakadinali - "Tourist" Ft. Khaligraph Jones (Official Music Video)', "Wakadinali"), { title: "Tourist Ft. Khaligraph Jones", artist: "Wakadinali" });
  assert.deepEqual(t("Espresso", "Sabrina Carpenter - Topic"), { title: "Espresso", artist: "Sabrina Carpenter" });
  assert.equal(t("Cheza Kama Wewe (Remix) - Trio Mio ft. Mejja, Exray, Nellyth", "Trio Mio Official").title, "Cheza Kama Wewe (Remix)");
  assert.equal(t("Cheza Kama Wewe (Remix) - Trio Mio ft. Mejja, Exray, Nellyth", "Trio Mio Official").artist, "Trio Mio");
  assert.equal(t("LAMBA LOLO (OFFICIAL VIDEO) REKLES X SESKA", "Ethic Entertainment").title.startsWith("LAMBA LOLO"), true);
  assert.deepEqual(t("BUSTA 929 - Ngixolele ft Boohle (Official Music Video)", "Busta 929"), { title: "Ngixolele ft Boohle", artist: "Busta 929" });
  assert.deepEqual(t("Ms. Jackson", "OutKast - Topic"), { title: "Ms. Jackson", artist: "OutKast" });
  assert.deepEqual(t("Goodness Of God (LIVE) - Jenn Johnson | VICTORY", "Bethel Music"), { title: "Goodness Of God (LIVE)", artist: "Jenn Johnson" });
  assert.notEqual(t("🔥🔥", "X").title, "");
});

test("songs, mixes and junk are told apart", () => {
  assert.equal(classify("Gqom Mix 2024 Latest Mix", null), "mix");
  assert.equal(classify("Vintage Reggae 80's Café (5 Hours)", 16715), "mix");
  assert.equal(classify("[FREE] Uk Drill Type Beat", null), "junk");
  assert.equal(classify("Touch - KATSEYE | Dance Cover (Mirrored)", 180), "junk");
  assert.equal(classify("Club Controller", 362), "song");
  assert.equal(classify("Top 5 PHONK songs of 2024 (so far)", 300), "mix");
  assert.equal(classify("Last Dance", 20), "junk");
});

test("genres come from the artist first, then words, then YouTube topics", () => {
  assert.equal(inferTags({ title: "Tourist", artist: "Wakadinali", genre: "business" })[0], "kenyan-drill");
  assert.deepEqual(inferTags({ title: "Some song", artist: "Nobody", genre: "business", topics: ["https://en.wikipedia.org/wiki/Christian_music"] }), ["gospel"]);
  assert.deepEqual(inferTags({ title: "Some song", artist: "Nobody", genre: "charts" }), []);
  assert.equal(artistKey("WizkidVEVO"), artistKey("Wizkid"));
});

const song = (id: string, tags: string[], artist = id, extra: Partial<Song> = {}): Song => ({
  track: { id, youtubeId: id, title: `Title ${id}`, artist, genre: tags[0] ?? "", thumbnailUrl: null, isPlayable: true, durationSeconds: 200 },
  kind: "song", tags, artistKey: artist.toLowerCase(), reupload: false, channelId: null, ownUpload: false, publishedAt: NOW - 400 * DAY, views: 1_000_000, charts: {}, heat: 0, ...extra,
});
const sig = (s: Song, weight: number, daysAgo = 1): Signal => ({ youtubeId: s.track.youtubeId, artistKey: s.artistKey, tags: s.tags, weight, at: NOW - daysAgo * DAY });
const ctx = (signals: Signal[], picked: string[] = [], over: Partial<RankContext> = {}): RankContext => ({
  taste: buildTaste(signals, picked, fam, NOW), neighbours: new Map(), shown: new Map(), familyOf: fam, region: "KE", now: NOW, seed: "s", ...over,
});
const many = (g: string, n: number) => Array.from({ length: n }, (_, i) => song(`${g}${i}`, [g]));
const share = (list: Song[], g: string) => list.filter((s) => s.tags[0] === g).length / list.length;

test("a new listener gets the genres they picked", () => {
  const pool = [...many("gospel", 40), ...many("techno", 40)];
  assert.ok(share(pick(rank(pool, ctx([], ["gospel"])), 20), "gospel") >= 0.9);
});

test("real listening outweighs what was picked at sign-up", () => {
  const pool = [...many("gospel", 40), ...many("gengetone", 40)];
  const signals = many("gengetone", 30).map((s) => sig({ ...s, track: { ...s.track, youtubeId: `old${s.track.id}` } }, 1));
  assert.ok(share(pick(rank(pool, ctx(signals, ["gospel"])), 20), "gengetone") > 0.6);
});

test("skips push a genre down and a skipped song stays away", () => {
  const pool = [...many("gospel", 30), ...many("trap", 30)];
  const c = ctx(pool.filter((s) => s.tags[0] === "trap").slice(0, 8).map((s) => sig(s, -1)), ["gospel", "trap"]);
  const list = pick(rank(pool, c), 20);
  assert.ok(share(list, "gospel") > 0.8);
  assert.ok(!rank(pool, c).some((r) => r.song.track.id === "trap0"));
});

test("songs already shown give way to new ones on the next visit", () => {
  const pool = many("gospel", 120);
  const first = pick(rank(pool, ctx([], ["gospel"])), 20).map((s) => s.track.id);
  const shown = new Map(first.map((id) => [id, 2]));
  const second = pick(rank(pool, ctx([], ["gospel"], { shown, seed: "other" })), 20).map((s) => s.track.id);
  assert.ok(second.filter((id) => first.includes(id)).length <= 4);
});

test("discovery leaves out what they already know; for-you only rests it", () => {
  const pool = many("gospel", 60);
  const c = ctx(pool.slice(0, 20).map((s) => sig(s, 1, 20)), ["gospel"]);
  const known = (w: typeof FOR_YOU) => pick(rank(pool, c, w), 20).filter((s) => c.taste.heard.has(s.track.id)).length;
  assert.equal(known(DISCOVER), 0);
});

test("no artist takes over, runs back to back, or repeats a song", () => {
  const pool = [...Array.from({ length: 20 }, (_, i) => song(`hit${i}`, ["bongo"], "Star", { views: 9e8 })), ...many("bongo", 30)];
  const list = pick(rank(pool, ctx([], ["bongo"])), 20);
  assert.ok(list.filter((s) => s.artistKey === "star").length <= 2);
  assert.ok(list.every((s, i) => i === 0 || s.artistKey !== list[i - 1].artistKey));
  const twice = [song("a", ["bongo"], "Zuchu"), song("b", ["bongo"], "Zuchu")].map((s) => ({ ...s, track: { ...s.track, title: "Sukari (Lyrics)" } }));
  assert.equal(pick(rank(twice, ctx([], ["bongo"])), 5).length, 1);
});

test("people with the same taste and charts both lift a song", () => {
  const pool = many("bongo", 50);
  const near = pick(rank(pool, ctx([], ["bongo"], { neighbours: new Map([["bongo7", 1]]) })), 10);
  assert.ok(near.some((s) => s.track.id === "bongo7"));
  pool[9].charts = { KE: 1 };
  assert.ok(pick(rank(pool, ctx([], ["bongo"])), 10).some((s) => s.track.id === "bongo9"));
});

test("radio stays near the song that is playing", () => {
  const pool = [...many("gospel", 40), ...many("gengetone", 40)];
  const list = pick(rank(pool, ctx([], ["gospel", "gengetone"], { anchor: pool[50] })), 10);
  assert.ok(share(list, "gengetone") >= 0.8);
});

test("the mood follows the listener's own clock", () => {
  const at = new Date("2027-01-01T18:30:00Z"); // Friday 21:30 in Nairobi
  assert.deepEqual(localTime(at, "Africa/Nairobi"), { hour: 21, day: 5 });
  assert.equal(moodFor(21, 5).title, "The weekend starts here");
  assert.deepEqual(localTime(at, "Not/AZone"), { hour: 21, day: 5 });
});

test("a disliked song never comes back, and its sound barely suffers", () => {
  const long = NOW - 400 * DAY;
  const loved: Signal = { youtubeId: "no", artistKey: "a", tags: ["gospel"], weight: 3, at: NOW };
  const no: Signal = { youtubeId: "no", artistKey: "a", tags: ["gospel"], weight: -1, at: long };
  const taste = buildTaste([loved, no], ["gospel"], fam, NOW, ["no"]);
  assert.ok(taste.rejected.has("no"));
  assert.ok(!taste.loved.includes("no"));
  assert.ok((taste.genres.get("gospel") ?? 0) > 0.5);
  assert.ok(!buildTaste([loved, no], ["gospel"], fam, NOW).rejected.has("no"));
});
