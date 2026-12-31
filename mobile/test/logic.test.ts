import assert from "node:assert/strict";
import { test } from "node:test";
import { applyFilters, batteryOnArrival, bestMatch, chargeMinutes, comparePrices, fits, freeOf, kwText, minutesLeft, paiseFor, planStops, reportedRate, rupees, status, totals, within } from "../src/logic.ts";
import type { Connector, Session, Station, Vehicle } from "../src/types.ts";

const now = Date.parse("2026-12-30T10:00:00Z");
const con = (x: Partial<Connector> = {}): Connector => ({ type: "CCS2", maxKw: 60, total: 4, free: null, outOfService: null, updatedAt: null, ...x });
const st = (connectors: Connector[], x: Partial<Station> = {}): Station => ({
  source: "google", id: "1", name: "A", operator: null, position: null, kmAway: null, address: "", mapsUrl: null, reportedPrice: null, lastChecked: null, temporarilyClosed: false,
  connectors, hasLiveStatus: false, kmFromStart: null, detourKm: null, credits: [], rating: null, reviews: null, facilities: { open24: null, parking: null, restroom: null }, ...x,
});
const car: Vehicle = { id: "v", name: "Car", rangeKm: 300, connectors: ["CCS2"], batteryKwh: 45, dcKw: 60, acKw: 7.2 };

test("status never claims a charger is free without a count", () => {
  assert.equal(status(st([con()]), now).text, "Live status not shared");
  assert.equal(status(st([]), now).tone, "none");
});
test("status counts only connectors that report, and marks old counts", () => {
  const fresh = st([con({ free: 3, updatedAt: "2026-12-30T09:56:00Z" }), con({ total: 9 })]);
  assert.deepEqual(status(fresh, now), { text: "3 of 4 free", detail: "updated 4 min ago", tone: "good" });
  assert.equal(status(st([con({ free: 3, updatedAt: "2026-12-30T05:00:00Z" })]), now).tone, "warn");
  assert.equal(status(st([con({ free: 3 })]), now).tone, "warn");
  assert.equal(status(st([con({ free: 0, updatedAt: "2026-12-30T09:56:00Z" })]), now).tone, "warn");
});
test("fits is unknown when connectors are not known", () => {
  assert.equal(fits(st([con()]), car), true);
  assert.equal(fits(st([con({ type: "CHAdeMO" })]), car), false);
  assert.equal(fits(st([con({ type: "CHAdeMO" }), con({ type: "Other" })]), car), null);
  assert.equal(fits(st([]), car), null);
  assert.equal(fits(st([con()]), null), null);
});
test("battery on arrival and filters", () => {
  assert.equal(batteryOnArrival(150, car, 80), 30);
  assert.equal(batteryOnArrival(null, car, 80), null);
  const list = [st([con({ maxKw: 7 })]), st([con({ free: 1 })])];
  assert.equal(applyFilters(list, ["fast"], car).length, 1);
  assert.equal(applyFilters(list, ["free", "fits"], car).length, 1);
});
test("rupees use Indian grouping", () => {
  assert.deepEqual([0, 5, 22_420, 100_000, 12_345_678, 1_234_567_890].map(rupees), ["₹0.00", "₹0.05", "₹224.20", "₹1,000.00", "₹1,23,456.78", "₹1,23,45,678.90"]);
});
test("totals count finished charges only", () => {
  const s = (x: Partial<Session>) => ({ state: "finished", networkName: "A", wh: 1000, totalPaise: 2000, createdAt: "2026-12-10T10:00:00Z", endedAt: "2026-12-10T10:30:00Z", ...x }) as Session;
  const t = totals([s({}), s({ networkName: "B", wh: 5000, totalPaise: 9000, endedAt: "2026-11-10T10:00:00Z" }), s({ state: "failed", totalPaise: 0 })]);
  assert.deepEqual([t.charges, t.wh, t.paise], [2, 6000, 11_000]);
  assert.deepEqual(t.months.map((m) => [m.key, m.paise]), [["2026-11", 9000], ["2026-12", 2000]]);
  assert.deepEqual(t.networks[0], { name: "B", wh: 5000 });
});
test("trip plan: fewest stops, keeps the reserve, says when it cannot be done", () => {
  const at = (km: number, x: Partial<Connector> = {}) => st([con(x)], { id: String(km), kmFromStart: km });
  const p = planStops([at(50), at(130), at(180), at(250, { maxKw: 7 }), at(320)], 420, car, 62);
  assert.deepEqual(p.stops.map((s) => [s.km, s.arrive, s.leave]), [[130, 19, 80], [320, 17, 80]]);
  assert.equal(p.arrive, 47);
  assert.deepEqual(planStops([], 100, car, 80), { stops: [], arrive: 47 });
  assert.equal(planStops([at(300)], 420, car, 62).arrive, null);
  assert.equal(planStops([st([con({ type: "CHAdeMO" })], { kmFromStart: 100 })], 420, car, 62).arrive, null);
});
test("charging time and the amount to hold", () => {
  assert.equal(chargeMinutes(car, 60, false, 20, 80), 27);
  assert.equal(chargeMinutes(car, 240, false, 20, 80), 27);
  assert.ok(chargeMinutes(car, 60, false, 80, 100)! > 15);
  assert.equal(chargeMinutes({ ...car, dcKw: null }, 60, false, 20, 80), null);
  assert.equal(paiseFor(20_700, 1900), 46_410);
});
test("best match weighs distance, speed, price and fit", () => {
  const s = (id: string, kmAway: number | null, c: Partial<Connector>, x: Partial<Station> = {}) => st([con(c)], { id, kmAway, ...x });
  assert.equal(bestMatch([s("slow", 1, { maxKw: 7 }), s("near", 4, {}), s("far", 40, { maxKw: 240 })], car)?.id, "near");
  assert.equal(bestMatch([s("dear", 3, {}, { reportedPrice: "40/kWh" }), s("cheap", 5, {}, { reportedPrice: "14/kWh" })], car)?.id, "cheap");
  assert.equal(bestMatch([s("full", 1, { free: 0 }), s("other", 1, { type: "CHAdeMO" }), s("unknown", null, {})], car), null);
});
test("reported prices are used only when clear", () => {
  const r = (reportedPrice: string | null) => reportedRate(st([], { reportedPrice }));
  assert.deepEqual([r("Rs 17.99/Kw"), r("19/kWh"), r("DC 240Kw @ Rs 17.99/Kw"), r("FREE"), r("500"), r(null)], [17.99, 19, null, null, null, null]);
});
test("price comparison keeps each network's cheapest station with a clear price", () => {
  const s = (id: string, operator: string, reportedPrice: string | null, x: Partial<Station> = {}) => st([con()], { id, operator, reportedPrice, ...x });
  const r = comparePrices([s("1", "A", "18/kWh"), s("2", "A", "16.5/kWh"), s("3", "B", "15/kWh"), s("4", "C", null), s("5", "D", "12/kWh", { temporarilyClosed: true })]);
  assert.deepEqual(r.map((x) => [x.station.id, x.rate]), [["3", 15], ["2", 16.5]]);
});
test("availability and power are only shown when known", () => {
  assert.equal(freeOf(st([con()])), null);
  assert.deepEqual(freeOf(st([con({ free: 2 }), con({ total: 9 })])), { free: 2, total: 4 });
  assert.deepEqual([kwText(st([con({ maxKw: 120 }), con(), con({ type: "Type 2", maxKw: 22 })])), kwText(st([con({ type: "Type 2", maxKw: 7.4 })])), kwText(st([con({ maxKw: null })]))], ["DC 60-120 kW", "AC 7.4 kW", null]);
});
test("history filters go by calendar month, and time left follows the real speed", () => {
  const at = (createdAt: string) => ({ createdAt }) as Session, d = new Date(2026, 11, 31), l = [at(new Date(2026, 11, 2).toISOString()), at(new Date(2026, 9, 1).toISOString()), at(new Date(2026, 8, 30).toISOString())];
  assert.deepEqual([within(l, "all", d).length, within(l, "month", d).length, within(l, "three", d).length], [3, 1, 2]);
  const s = { startedAt: new Date(0).toISOString(), wh: 5000, paisePerKwh: 1900, gstPercent: 18, holdPaise: 22_420 } as Session;
  assert.equal(minutesLeft(s, 600_000), 10);
  assert.equal(minutesLeft({ ...s, wh: 0 }, 600_000), null);
});
