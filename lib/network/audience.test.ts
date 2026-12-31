import assert from "node:assert/strict";
import { test } from "node:test";

import { ALL_DAYS, EVERYONE, audienceOptions, forecast, isOnPace, matchesAudience, networkStatus, routeKey, type NetworkRoom } from "./audience";

const bus: NetworkRoom = {
  hostId: "sacco", hostName: "Umoja", kind: "vehicle", industry: "Public Transport (Sacco / PSV)", city: null,
  route: { key: routeKey("46", "CBD", "Kawangware"), label: "46" },
  capacity: 33, roomType: "Vehicle", pairedScreens: 1, cpms: [400],
};
const bar: NetworkRoom = {
  hostId: "bar", hostName: "Sunset", kind: "venue", industry: "Bar & Nightclub", city: "Nairobi", route: null,
  capacity: 100, roomType: "Bar", pairedScreens: 2, cpms: [600, 600],
};
const plan = {
  startDate: "2027-01-04", endDate: "2027-01-10", days: ALL_DAYS,
  activeStart: "06:00", activeEnd: "09:00", frequencyMinutes: 15, budget: 1_000_000,
};
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test("the same route matches however it was typed", () => {
  assert.equal(routeKey(" 46", "cbd", "Kawangware "), routeKey("46", "CBD", "kawangware"));
});

test("audience: vehicles by route, venues by type and city", () => {
  assert.ok(matchesAudience(bus, EVERYONE) && matchesAudience(bar, EVERYONE));
  assert.ok(!matchesAudience(bus, { ...EVERYONE, vehicles: false }));
  assert.ok(!matchesAudience(bus, { ...EVERYONE, routes: ["111|cbd|ngong"] }));
  assert.ok(!matchesAudience({ ...bus, route: null }, { ...EVERYONE, routes: [bus.route!.key] }));
  assert.ok(matchesAudience(bus, { ...EVERYONE, cities: ["Mombasa"] }), "a city filter is about venues");
  assert.ok(!matchesAudience(bar, { ...EVERYONE, cities: ["Mombasa"] }));
  assert.ok(!matchesAudience({ ...bar, city: null }, { ...EVERYONE, cities: ["Nairobi"] }));
  assert.ok(!matchesAudience(bar, { ...EVERYONE, industries: ["Restaurant & Café"] }));
});

test("options count bookable screens and leave vehicles out of the venue filters", () => {
  const o = audienceOptions([bus, { ...bus, hostId: "other" }, bar]);
  assert.deepEqual(o.routes.map((r) => r.screens), [2]);
  assert.deepEqual(o.industries, [{ value: "Bar & Nightclub", label: "Bar & Nightclub", screens: 2 }]);
  assert.deepEqual(o.cities.map((c) => c.value), ["Nairobi"]);
});

test("forecast: only the chosen weekdays count", () => {
  assert.equal(forecast([bus], plan).days, 7);
  assert.equal(forecast([bus], { ...plan, days: [5, 6] }).days, 2);
  assert.equal(forecast([bus], { ...plan, startDate: "2027-01-06", days: [0] }).days, 0);
  assert.equal(forecast([bus], { ...plan, startDate: "2027-01-06", days: [0] }).cost, 0);
  // Commutes are busier on weekdays than on Sunday.
  assert.ok(forecast([bus], { ...plan, days: [0] }).reachPerDay > forecast([bus], { ...plan, days: [6] }).reachPerDay);
});

test("forecast: cost follows each owner's price", () => {
  const f = forecast([bus], plan);
  close(f.cost, (f.views / 1000) * 400);
  const both = forecast([bus, bar], plan);
  close(both.cost, f.cost + forecast([bar], plan).cost);
  assert.equal(both.screens, 3);
  assert.equal(both.hosts, 2);
});

test("forecast: a small budget scales delivery down", () => {
  const full = forecast([bus, bar], plan);
  assert.equal(full.funded, 1);
  const half = forecast([bus, bar], { ...plan, budget: full.cost / 2 });
  close(half.cost, full.cost / 2);
  close(half.views, full.views / 2);
  close(half.reachPerDay, full.reachPerDay / 2);
  close(half.funded, 0.5);
});

test("forecast: nobody matched", () => {
  const f = forecast([], plan);
  assert.deepEqual([f.screens, f.views, f.cost], [0, 0, 0]);
});

test("pacing: the budget is shared over the days left, then over the day's hours", () => {
  // KES 700 over Mon–Sun, 06:00–10:00: 100 a day, 25 an hour.
  const c = { budget: 700, spent: 0, spentToday: 0, endDate: "2027-01-10", days: ALL_DAYS, activeStart: "06:00", activeEnd: "10:00" };
  const at = (isoDate: string, hour: number) => ({ isoDate, minutes: hour * 60 });
  assert.ok(isOnPace(c, at("2027-01-04", 6)), "the first play needs no head start");
  assert.ok(isOnPace({ ...c, spent: 25, spentToday: 25 }, at("2027-01-04", 7)));
  assert.ok(!isOnPace({ ...c, spent: 26, spentToday: 26 }, at("2027-01-04", 7)));
  assert.ok(!isOnPace({ ...c, spent: 101, spentToday: 101 }, at("2027-01-04", 10)));
  // Screens were off for six days, so the last day may spend everything left.
  assert.ok(isOnPace({ ...c, spent: 690, spentToday: 590 }, at("2027-01-10", 10)));
  assert.ok(isOnPace({ ...c, budget: null, spent: 1e6, spentToday: 1e6 }, at("2027-01-04", 6)));
  // 22:00–02:00 is a quarter gone at 23:00 and three quarters gone at 01:00.
  const night = { ...c, activeStart: "22:00", activeEnd: "02:00", spent: 50, spentToday: 50 };
  assert.ok(!isOnPace(night, at("2027-01-04", 23)));
  assert.ok(isOnPace(night, at("2027-01-04", 1)));
});

test("status reads from the approvals, dates and spend", () => {
  const base = { status: "active", startDate: "2027-01-04", endDate: "2027-01-10", budget: 1000, spent: 0, today: "2027-01-05" };
  assert.equal(networkStatus({ ...base, approvals: ["pending"] }), "Waiting for approval");
  assert.equal(networkStatus({ ...base, approvals: ["declined", "pending"] }), "Waiting for approval");
  assert.equal(networkStatus({ ...base, approvals: ["declined"] }), "Declined");
  assert.equal(networkStatus({ ...base, approvals: ["pending", "approved"] }), "Live");
  assert.equal(networkStatus({ ...base, approvals: ["approved"], today: "2027-01-01" }), "Scheduled");
  assert.equal(networkStatus({ ...base, approvals: ["approved"], today: "2027-01-11" }), "Ended");
  assert.equal(networkStatus({ ...base, approvals: ["approved"], status: "paused" }), "Paused");
  assert.equal(networkStatus({ ...base, approvals: ["approved"], status: "completed", spent: 1000 }), "Budget used");
});
