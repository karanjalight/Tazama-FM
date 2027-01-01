import assert from "node:assert/strict";
import { test } from "node:test";

import { buildCharacter, levelOf, matchMinds, mindFromPicks, readLook, unlocked, type Mind } from "./character";

const mind = (over: Partial<Mind>): Mind => ({ ...mindFromPicks(["amapiano"]), plays: 50, night: 0.1, discovery: 0.5, loyalty: 0.3, throwback: 0, fresh: 0, ...over });

test("the same listening always gives the same character", () => {
  assert.deepEqual(buildCharacter(mind({}), "a"), buildCharacter(mind({}), "a"));
});

test("sign-up picks are enough for a character, without guessing at habits", () => {
  const c = buildCharacter(mindFromPicks(["gospel"]), "a");
  assert.equal(c.title, "Choir Leader");
  assert.deepEqual(c.traits.map((t) => t.key), ["energy"]);
});

test("habits give the title its first word", () => {
  assert.match(buildCharacter(mind({ night: 0.9 }), "a").title, /^Midnight /);
  assert.match(buildCharacter(mind({ loyalty: 0.95 }), "a").title, /^Devoted /);
  assert.match(buildCharacter(mind({}), "a").title, /^Electric /);
});

test("nobody is left without one", () => {
  assert.equal(buildCharacter(mindFromPicks([]), "a").title, "Free Spirit");
  assert.ok(buildCharacter(mindFromPicks(["not-a-genre"]), "a").look.shape);
});

test("people with one taste still look different from each other", () => {
  const looks = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(buildCharacter(mindFromPicks(["amapiano", "rnb"]), `p${i}`).look)));
  assert.ok(looks.size >= 6);
});

test("only real items can be worn", () => {
  assert.deepEqual(readLook({ hat: "crown", eyes: "<script>", other: 1 }), { hat: "crown" });
  assert.deepEqual(readLook("x"), {});
  assert.equal(buildCharacter(mind({}), "a", { hat: "crown" }).look.hat, "crown");
  assert.equal(unlocked("hat", "crown", 7), false);
  assert.equal(unlocked("hat", "crown", 8), true);
  assert.equal(unlocked("hat", "cap", 1), true);
});

test("levels climb and never skip", () => {
  assert.deepEqual(levelOf(0), { level: 1, into: 0, need: 12 });
  assert.equal(levelOf(11).level, 1);
  assert.equal(levelOf(12).level, 2);
  for (let p = 1; p < 3000; p++) {
    const [a, b] = [levelOf(p - 1), levelOf(p)];
    assert.ok(b.level - a.level <= 1 && b.into >= 0 && b.into < b.need);
  }
});

test("matching: same taste is close, neighbours are nearer than strangers, sharing artists helps", () => {
  const m = (genres: string[], artists: string[] = []) => ({ ...mindFromPicks(genres), artists: artists.map((a): [string, string, number] => [a, a, 0.2]) });
  const a = m(["amapiano", "afrobeats"], ["x", "y", "z", "w"]);
  assert.ok(matchMinds(a, a)!.percent >= 95);
  assert.ok(matchMinds(a, m(["country"]))!.percent < 15);
  assert.ok(matchMinds(a, m(["amapiano", "afrobeats"], ["x", "y", "z"]))!.percent > matchMinds(a, m(["amapiano", "afrobeats"], ["q", "r", "s"]))!.percent);
  assert.deepEqual(matchMinds(a, m(["amapiano"], ["x"]))!.artists, ["x"]);
  assert.equal(matchMinds(a, mindFromPicks([])), null);
  assert.equal(matchMinds(a, m(["rnb"]))!.percent, matchMinds(m(["rnb"]), a)!.percent);
});
