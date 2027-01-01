import assert from "node:assert/strict";
import { test } from "node:test";

import { readMind, type Heard } from "./mind";

const NOW = Date.parse("2026-06-10T12:00:00Z");
const heard = (i: number, over: Partial<Heard> = {}): Heard => ({ youtube_id: `v${i}`, title: "t", artist: "a", played_at: "2026-06-09T09:00:00Z", good: true, artistKey: `a${i}`, artistName: `A${i}`, tags: ["amapiano"], publishedAt: null, ...over });
const many = (n: number, over: (i: number) => Partial<Heard> = () => ({})) => Array.from({ length: n }, (_, i) => heard(i, over(i)));

test("a few plays say nothing about habits", () => {
  const m = readMind(many(5), ["rnb"], NOW);
  assert.equal(m.night, null);
  assert.equal(m.loyalty, null);
  assert.equal(m.plays, 5);
});

test("nights are counted on the clock in Nairobi", () => {
  // 20:00 UTC is 23:00 there; 05:00 UTC is 08:00.
  assert.equal(readMind(many(10, () => ({ played_at: "2026-06-09T20:00:00Z" })), [], NOW).night, 1);
  assert.equal(readMind(many(10, () => ({ played_at: "2026-06-09T05:00:00Z" })), [], NOW).night, 0);
});

test("replays read as loyal, new songs as curious", () => {
  const loyal = readMind(many(20, () => ({ youtube_id: "v", artistKey: "k", artistName: "K" })), [], NOW);
  assert.equal(loyal.loyalty, 1);
  assert.ok(loyal.discovery! < 0.1);
  assert.equal(readMind(many(20), [], NOW).discovery, 1);
});

test("listening outgrows the sign-up picks, and skips count for nothing", () => {
  assert.equal(readMind(many(30), ["rnb"], NOW).genres[0][0], "amapiano");
  assert.equal(readMind(many(30, () => ({ good: false })), ["rnb"], NOW).genres[0][0], "rnb");
});

test("songs with no known date don't decide old or new", () => {
  assert.equal(readMind(many(30), [], NOW).throwback, null);
  assert.equal(readMind(many(30, () => ({ publishedAt: Date.parse("2012-01-01") })), [], NOW).throwback, 1);
});
