import assert from "node:assert/strict";
import { test } from "node:test";

import type { ChatMessage } from "./types";
import { mergeMessages } from "./merge";

const m = (id: string, at: string, over: Partial<ChatMessage> = {}) => ({ id, createdAt: at, body: id, ...over }) as ChatMessage;

test("newer versions win, order is by time, and unsent ones stay last", () => {
  const have = [m("a", "1"), m("c", "3"), m("tmp", "0", { status: "sending" })];
  const out = mergeMessages(have, [m("c", "3", { deleted: true }), m("b", "2")]);
  assert.deepEqual(out.map((x) => x.id), ["a", "b", "c", "tmp"]);
  assert.equal(out[2].deleted, true);
});
