import assert from "node:assert/strict";
import { test } from "node:test";

import { allowedDrift, couldHaveEnded, isOverdue, positionAt, readClock, withPending } from "./clock";
import type { LiveMessage, LivePlayback } from "./types";

const play = (over: Partial<LivePlayback> = {}) => ({ track: { youtubeId: "a" }, isPlaying: true, positionMs: 0, at: 1_000_000, durationMs: 200_000, ...over }) as LivePlayback;
const after = (s: number) => 1_000_000 + s * 1000;

test("the song moves on by itself, and stops at its end", () => {
  assert.equal(positionAt(play(), after(30)), 30_000);
  assert.equal(positionAt(play({ positionMs: 5_000 }), after(30)), 35_000);
  assert.equal(positionAt(play({ isPlaying: false, positionMs: 5_000 }), after(30)), 5_000);
  assert.equal(positionAt(play(), after(999)), 200_000);
  assert.equal(positionAt(play(), after(-5)), 0);
});

test("a room left alone is due a new song; a paused one isn't", () => {
  assert.equal(isOverdue(play(), after(203)), false);
  assert.equal(isOverdue(play(), after(206)), true);
  assert.equal(isOverdue(play({ isPlaying: false }), after(9999)), false);
  assert.equal(isOverdue(play({ durationMs: null }), after(600)), false);
  assert.equal(isOverdue(play({ durationMs: null }), after(1000)), true);
  assert.equal(isOverdue(play({ track: null }), after(0)), true);
});

test("nobody can end a song early by saying it's over", () => {
  assert.equal(couldHaveEnded(play(), after(60)), false);
  assert.equal(couldHaveEnded(play(), after(195)), true);
  assert.equal(couldHaveEnded(play({ isPlaying: false }), after(195)), false);
});

test("the fastest reply sets the clock, until it's old", () => {
  const quick = readClock(null, 1_000, 1_100, 6_050);
  assert.equal(quick.offset, 5_000);
  assert.equal(readClock(quick, 2_000, 6_000, 9_000), quick);
  assert.notEqual(readClock(quick, 700_000, 704_000, 708_000), quick);
});

test("each jump makes the next less eager", () => {
  assert.equal(allowedDrift(0), 2_000);
  assert.equal(allowedDrift(2), 6_000);
  assert.equal(allowedDrift(50), 8_000);
});

test("a message that got through isn't shown twice", () => {
  const m = (id: string) => ({ id }) as LiveMessage;
  assert.deepEqual(withPending([m("1"), m("2")], [m("2"), m("3")]).map((x) => x.id), ["1", "2", "3"]);
});
