import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePlate, rideDate, vehicleDisplayName } from "./fleet-rules";

test("normalizePlate: one spelling per Kenyan plate", () => {
  for (const raw of ["kda123a", "KDA 123A", " kda-123a "]) assert.equal(normalizePlate(raw), "KDA 123A");
  assert.equal(normalizePlate("KBZ 456"), "KBZ 456");
});

test("normalizePlate: other formats pass, junk doesn't", () => {
  assert.equal(normalizePlate("UBA 123 C"), "UBA123C");
  for (const raw of ["", "abc", "MATATU", "12345678901"]) assert.equal(normalizePlate(raw), null);
});

test("vehicleDisplayName: nickname is optional", () => {
  assert.equal(vehicleDisplayName("KDA 123A", "  Kilele  "), "Kilele (KDA 123A)");
  assert.equal(vehicleDisplayName("KDA 123A", " "), "KDA 123A");
});

test("rideDate: the day rolls over at local midnight", () => {
  assert.equal(rideDate(new Date("2026-12-30T21:30:00Z"), "Africa/Nairobi"), "2026-12-31");
  assert.equal(rideDate(new Date("2026-12-30T20:30:00Z"), "Africa/Nairobi"), "2026-12-30");
  assert.equal(rideDate(new Date("2026-12-30T21:30:00Z"), "nope"), "2026-12-30");
});
