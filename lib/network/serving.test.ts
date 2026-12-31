import assert from "node:assert/strict";
import { test } from "node:test";

import { fullyBookedRooms } from "./serving";

test("a room is taken over only when every screen in it is booked", () => {
  const screens = [
    { id: "a", roomId: "bus" },
    { id: "b", roomId: "bar" },
    { id: "c", roomId: "bar" },
    { id: "d", roomId: null },
  ];
  assert.deepEqual([...fullyBookedRooms(screens, new Set(["a", "b", "d"]))], ["bus"]);
  assert.deepEqual([...fullyBookedRooms(screens, new Set(["b", "c"]))], ["bar"]);
});
