import assert from "node:assert/strict";
import { test } from "node:test";
import { applyFilters, batteryOnArrival, fits, rupees, status, totals } from "../src/logic.ts";
import type { Connector, Session, Station, Vehicle } from "../src/types.ts";

const now = Date.parse("2026-12-30T10:00:00Z");
const con = (x: Partial<Connector> = {}): Connector => ({ type: "CCS2", maxKw: 60, total: 4, free: null, outOfService: null, updatedAt: null, ...x });
const st = (connectors: Connector[], x: Partial<Station> = {}): Station => ({
  source: "google", id: "1", name: "A", address: "", mapsUrl: null, reportedPrice: null, lastChecked: null, temporarilyClosed: false,
  connectors, hasLiveStatus: false, kmFromStart: null, detourKm: null, credits: [], ...x,
});
const car: Vehicle = { id: "v", name: "Car", rangeKm: 300, connectors: ["CCS2"] };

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
