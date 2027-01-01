import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

import { genrePhoto } from "../genre-photos";
import { GENRES } from "../genres";
import { artistIndex, factsInWords, guests } from "./artist-index";
import { editorialPlaylist, exploreArtists, similarArtists } from "./artists";
import type { Catalog } from "./catalog";
import { findArtists, findSongs, nearly } from "./find";
import { buildTaste } from "./rank";
import { choosePage, shorten } from "./stories";
import type { Song } from "./types";

const NOW = Date.now();
const song = (id: string, title: string, artist: string, tags: string[], views = 1e6, extra: Partial<Song> = {}): Song => ({
  track: { id, youtubeId: id, title, artist, genre: tags[0], thumbnailUrl: null, isPlayable: true, durationSeconds: 200, views },
  kind: "song", tags, artistKey: artist.split(/ & | ft/)[0].toLowerCase().replace(/\W/g, ""), reupload: false, channelId: null, ownUpload: false, publishedAt: NOW - 9e9, views, charts: {}, heat: 0, ...extra,
});
const songs = [
  song("1", "Last Last", "Burna Boy", ["afrobeats"], 4e8),
  song("2", "Common Person", "Burna Boy", ["afrobeats"], 9e7),
  song("3", "Satisfy", "Njerae & Nyashinski", ["afrobeats"], 3e6),
  song("4", "Malaika", "Nyashinski", ["hip-hop"], 2e7),
  song("5", "Mungu Pekee", "Nyashinski", ["hip-hop"], 5e7),
  song("6", "Calm Down", "Rema", ["afrobeats"], 9e8),
  song("7", "Burna Anthem", "Nobody Knows", ["trap"], 5e3),
  song("8", "Beyoncé Tribute", "Njerae", ["rnb"], 1e5),
];
const catalog: Catalog = { songs, byId: new Map(songs.map((s) => [s.track.id, s])), charts: new Map(), facts: new Map() };
const ids = (l: Song[]) => l.map((s) => s.track.id);

test("search finds songs by title, artist, genre, accents and small typos", () => {
  assert.equal(ids(findSongs(catalog, "last last"))[0], "1");
  assert.deepEqual(ids(findSongs(catalog, "burna")).slice(0, 2), ["1", "2"]);
  assert.equal(ids(findSongs(catalog, "calm down rema"))[0], "6");
  assert.deepEqual(ids(findSongs(catalog, "beyonce")), ["8"]);
  assert.equal(ids(findSongs(catalog, "nyashinsky"))[0], "5");
  assert.deepEqual(findSongs(catalog, "zzzz"), []);
  assert.deepEqual(findSongs(catalog, "  "), []);
  assert.equal(findArtists(catalog, "burna boy last last")[0].name, "Burna Boy");
  assert.ok(nearly("rema", "reme") && nearly("rema", "rmea") && nearly("rema", "rem") && !nearly("rema", "dema1"));
});

test("artists get their own songs, their features and honest words", () => {
  const { bySlug } = artistIndex(catalog);
  const n = bySlug.get("nyashinski")!;
  assert.deepEqual(ids(n.songs), ["5", "4"]);
  assert.deepEqual(ids(n.features), ["3"]);
  assert.deepEqual(guests(song("x", "Go Low ft. Mejja & Exray", "Trio Mio", [])), ["mejja", "exray"]);
  assert.match(factsInWords(n), /Hip-Hop.*Mungu Pekee.*50M/);
  // One song from an unknown name isn't an artist page.
  assert.equal(bySlug.get("nobody-knows"), undefined);
  assert.ok(similarArtists(catalog, n, "s").some((a) => a.name === "Njerae"));
  assert.deepEqual(editorialPlaylist(catalog, "this-is-nyashinski")!.tracks.map((t) => t.id), ["5", "4", "3"]);
  assert.ok(editorialPlaylist(catalog, "nyashinski-radio")!.tracks.length > 2);
  assert.equal(editorialPlaylist(catalog, "this-is-nobody"), null);
  const a = exploreArtists(catalog, { seed: "q", page: 0, size: 2 });
  const b = exploreArtists(catalog, { seed: "q", page: 1, size: 2 });
  assert.equal(new Set([...a.artists, ...b.artists].map((x) => x.slug)).size, a.artists.length + b.artists.length);
});

test("a story is only used when the page is surely about that artist", () => {
  const bien = { title: "Bien-Aimé Baraza", index: 1, description: "Kenyan musician", extract: "Bien-Aimé Alusa Baraza, popularly known as Bien, is a Kenyan musician and music executive." };
  const french = { title: "Bien (rapper)", index: 2, description: "French rapper", extract: "Bien is a French rapper." };
  assert.equal(choosePage("Bien", ["afrobeats"], [french, bien]), bien);
  assert.equal(choosePage("Njerae", ["afrobeats"], [bien]), null);
  assert.equal(choosePage("Thriller", ["pop"], [{ title: "Thriller (album)", description: "1982 album by Michael Jackson", extract: "Thriller is the sixth album by the American singer Michael Jackson." }]), null);
  assert.equal(choosePage("Mercury", ["pop"], [{ title: "Mercury", extract: "Mercury may refer to: a band, a planet." }]), null);
  assert.equal(shorten("Soprano (French pronunciation: [sɔ]; born 1979) is a rapper. He sings."), "Soprano is a rapper. He sings.");
  assert.equal(shorten("One is here. Two is here. Three is here.", 26), "One is here. Two is here.");
});

test("genres picked at sign-up stay the base after months of other listening", () => {
  const habit = Array.from({ length: 200 }, (_, i) => ({ youtubeId: `t${i}`, artistKey: "x", tags: ["trap"], weight: 1, at: NOW }));
  const taste = buildTaste(habit, ["gospel"], () => undefined, NOW);
  assert.ok(taste.genres.get("gospel")! >= 0.5);
  assert.equal(taste.genres.get("trap"), 1);
  const skips = Array.from({ length: 30 }, (_, i) => ({ youtubeId: `g${i}`, artistKey: "y", tags: ["gospel"], weight: -1, at: NOW }));
  assert.ok(buildTaste(skips, ["gospel"], () => undefined, NOW).genres.get("gospel")! < 0);
  // Following an artist is a taste, not a play.
  assert.equal(buildTaste([{ youtubeId: "", artistKey: "bien", tags: ["afrobeats"], weight: 4, at: NOW }], [], () => undefined, NOW).heard.size, 0);
});

test("every genre has a photo that exists", () => {
  for (const g of [...GENRES.map((x) => x.value), "instrumental", "made-up"]) assert.ok(existsSync(`public${genrePhoto(g)}`), g);
});
