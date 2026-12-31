import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_MIX_GENRES, blendSharedMix, sameGenres, tallyGenres } from "./shared-playlist";

const share = (mix: { weighted: string[] }, genre: string) => mix.weighted.filter((g) => g === genre).length;

test("blend: an empty vehicle plays the sacco's genres", () => {
  assert.deepEqual(blendSharedMix(["gospel", "benga"], []).genres, ["gospel", "benga"]);
});

test("blend: every passenger has one vote, however many genres they pick", () => {
  const mix = blendSharedMix([], [["amapiano"], ["gospel", "jazz", "reggae"]]);
  assert.equal(share(mix, "amapiano"), share(mix, "gospel") + share(mix, "jazz") + share(mix, "reggae"));
});

test("blend: passengers outweigh the sacco once more than one is on board", () => {
  const mix = blendSharedMix(["gospel"], [["amapiano"], ["amapiano"], ["jazz"]]);
  assert.equal(mix.genres[0], "amapiano");
  assert.ok(share(mix, "gospel") < share(mix, "amapiano"));
});

test("blend: a tie goes to the passenger", () => {
  assert.equal(blendSharedMix(["gospel"], [["amapiano"]]).genres[0], "amapiano");
});

test("blend: repeats and extra picks can't stuff the vote", () => {
  const mix = blendSharedMix([], [["jazz", "jazz", "jazz"], ["pop"]]);
  assert.equal(share(mix, "jazz"), share(mix, "pop"));
  assert.ok(!blendSharedMix([], [["a", "b", "c", "d"]]).genres.includes("d"));
});

test("blend: capped, and nothing in means nothing out", () => {
  assert.equal(blendSharedMix([], ["a", "b", "c", "d", "e", "f", "g"].map((g) => [g])).genres.length, MAX_MIX_GENRES);
  assert.deepEqual(blendSharedMix(["play-anything"], []), { genres: [], weighted: [] });
});

test("tallyGenres counts people, most popular first", () => {
  assert.deepEqual(tallyGenres([["jazz", "pop"], ["pop"], []]), [
    { genre: "pop", passengers: 2 },
    { genre: "jazz", passengers: 1 },
  ]);
});

test("sameGenres ignores order", () => {
  assert.ok(sameGenres(["a", "b"], ["b", "a"]));
  assert.ok(!sameGenres(["a"], ["a", "b"]));
});
