import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createApp } from "../src/app.ts";
import { DailyBudget } from "../src/budget.ts";
import { decode, encode, km, split, type Point } from "../src/polyline.ts";
import { mockGoogle } from "../src/mockGoogle.ts";
import { GoogleSource } from "../src/sources/google.ts";
import { SavedListSource } from "../src/sources/savedList.ts";

const KEY = "test-key-not-real";
const saved = new SavedListSource("data");
const open: Server[] = [];
after(() => open.forEach((s) => s.close()));
const listen = (s: Server) => new Promise<string>((r) => s.listen(0, "127.0.0.1", () => { open.push(s); r(`http://127.0.0.1:${(s.address() as AddressInfo).port}`); }));

/** A stand-in for Google that records each request and gives the reply we choose. */
async function setup(reply: (path: string, body: any, n: number) => { status?: number; json: unknown }, limit = 50, perMinute = 100) {
  const calls: { path: string; body: any; headers: any }[] = [];
  const google = await listen(createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c)).on("end", () => {
      const body = raw ? JSON.parse(raw) : null;
      calls.push({ path: req.url!, body, headers: req.headers });
      const r = reply(req.url!, body, calls.length);
      res.writeHead(r.status ?? 200, { "Content-Type": "application/json" }).end(JSON.stringify(r.json));
    });
  }));
  const budget = new DailyBudget(limit, join(mkdtempSync(join(tmpdir(), "av-")), "usage.json"));
  const source = new GoogleSource({ key: KEY, budget, placesUrl: google, routesUrl: google });
  const app = await listen(createServer(createApp({ sources: [source, saved], budget, perMinute })));
  const get = async (p: string) => { const r = await fetch(app + p); const t = await r.text(); return { status: r.status, text: t, json: JSON.parse(t), headers: r.headers }; };
  return { calls, get, budget };
}
const place = (id: string, more = {}) => ({ id, displayName: { text: `Station ${id}` }, formattedAddress: "Hyderabad", googleMapsUri: "https://maps.google.com/?cid=1", businessStatus: "OPERATIONAL", ...more });
const ev = (c: object) => ({ evChargeOptions: { connectorAggregation: [c] } });

test("near: passes on live counts and says when they are missing", async () => {
  const t = await setup(() => ({ json: { places: [
    place("a", ev({ type: "EV_CONNECTOR_TYPE_CCS_COMBO_2", maxChargeRateKw: 60, count: 4, availableCount: 0, outOfServiceCount: 1, availabilityLastUpdateTime: "2026-12-30T10:00:00Z" })),
    place("b", ev({ type: "EV_CONNECTOR_TYPE_TYPE_2", maxChargeRateKw: 7.4, count: 2 })),
    place("c", { businessStatus: "CLOSED_PERMANENTLY" }),
  ] } }));
  const r = await t.get("/api/stations/near?place=Madhapur");
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.stations.map((s: any) => [s.id, s.hasLiveStatus, s.connectors[0].free]), [["a", true, 0], ["b", false, null]]);
  assert.equal(r.json.stations[0].connectors[0].type, "CCS2");
  assert.equal(r.json.attribution, "Google Maps");
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.equal(t.calls[0]!.headers["x-goog-api-key"], KEY);
  assert.match(t.calls[0]!.headers["x-goog-fieldmask"], /places\.evChargeOptions/);
  assert.ok(!r.text.includes(KEY));
});

test("between: searches a long route in pieces, orders stations and removes repeats", async () => {
  const line: Point[] = Array.from({ length: 101 }, (_, i) => [17, 78 + i * 0.03]);
  let piece = 0;
  const t = await setup((path) => {
    if (path.includes("computeRoutes")) return { json: { routes: [{ distanceMeters: 300_000, duration: "18000s", polyline: { encodedPolyline: encode(line) } }] } };
    return piece++ === 0
      ? { json: { places: [place("x"), place("y")], routingSummaries: [{ legs: [{ distanceMeters: 140_000 }, { distanceMeters: 15_000 }] }, { legs: [{ distanceMeters: 20_000 }, { distanceMeters: 130_000 }] }] } }
      : { json: { places: [place("x"), place("z")], routingSummaries: [{ legs: [{ distanceMeters: 10_000 }, { distanceMeters: 160_000 }] }, { legs: [{ distanceMeters: 50_000 }, { distanceMeters: 102_000 }] }] } };
  });
  const r = await t.get("/api/stations/between?from=Hyderabad&to=Vijayawada");
  assert.equal(r.status, 200);
  assert.equal(t.calls.length, 3);
  assert.deepEqual([r.json.distanceKm, r.json.driveMinutes], [300, 300]);
  assert.deepEqual(r.json.stations.map((s: any) => s.id), ["y", "x", "z"]);
  assert.deepEqual(r.json.stations.map((s: any) => Math.round(s.kmFromStart)), [20, 140, 200]);
  assert.equal(t.budget.left, 47);
});

test("daily limit stops paid requests and survives a restart", async () => {
  const t = await setup(() => ({ json: {} }), 1);
  assert.equal((await t.get("/api/stations/near?place=Madhapur")).status, 200);
  const r = await t.get("/api/stations/near?place=Madhapur");
  assert.deepEqual([r.status, r.json.error, t.calls.length], [429, "daily_limit", 1]);
  const file = join(mkdtempSync(join(tmpdir(), "av-")), "u.json");
  new DailyBudget(2, file).spend(2);
  assert.ok(readFileSync(file, "utf8").includes('"used":2'));
  assert.throws(() => new DailyBudget(2, file).spend(1));
});

test("clear errors: refused key, bad input, no route, too many searches", async () => {
  const bad = await setup((p) => p.includes("computeRoutes") ? { json: {} } : { status: 403, json: { error: { message: `denied for ${KEY}` } } }, 50, 5);
  const r = await bad.get("/api/stations/near?place=Madhapur");
  assert.deepEqual([r.status, r.json.error, r.text.includes(KEY)], [502, "key_problem", false]);
  assert.equal((await bad.get("/api/stations/near?place=")).status, 400);
  assert.equal((await bad.get("/api/stations/between?from=Pune&to=pune")).status, 400);
  assert.equal((await bad.get("/api/stations/between?from=Pune&to=Mars")).json.error, "no_route");
  assert.equal((await bad.get("/api/nothing")).status, 404);
  await bad.get("/api/stations/near?place=");
  assert.equal((await bad.get("/api/stations/near?place=Pune")).json.error, "too_fast");
});

test("route format: known example, round trip and splitting", () => {
  // The example from Google's description of the format.
  const pts: Point[] = [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]];
  assert.equal(encode(pts), "_p~iF~ps|U_ulLnnqC_mqNvxq`@");
  assert.deepEqual(decode(encode(pts)), pts);
  const line: Point[] = Array.from({ length: 50 }, (_, i) => [17, 78 + i * 0.1]);
  const s = split(line, 4);
  assert.equal(s.length, 4);
  assert.ok(Math.abs(s.reduce((a, p) => a + p.share, 0) - 1) < 1e-9);
  assert.deepEqual(s[0]!.points.at(-1), s[1]!.points[0]);
  assert.ok(Math.abs(km([17.385, 78.4867], [16.5062, 80.648]) - 249) < 5);
});

test("position search and one station by id use the right Google requests", async () => {
  const t = await setup((path) => ({ json: path.includes("searchText") ? { places: [place("abcde")] } : place("abcde") }));
  assert.equal((await t.get("/api/stations/near?lat=17.44&lng=78.38")).json.stations.length, 1);
  assert.equal(t.calls[0]!.body.locationBias.circle.center.latitude, 17.44);
  assert.equal((await t.get("/api/stations/near?lat=x&lng=78")).status, 400);
  assert.equal((await t.get("/api/stations/google/abcde")).json.station.name, "Station abcde");
  assert.equal(t.calls[1]!.path, "/v1/places/abcde");
  assert.equal((await t.get("/api/stations/google/..%2Fadmin")).status, 404);
  assert.equal(t.calls.length, 2);
});

test("saved list: real places, honest about live status, no Google requests", async () => {
  const near = await saved.near("Madhapur, Bengaluru");
  assert.equal(near.length, 40);
  assert.ok(near.every((s) => !s.hasLiveStatus && s.connectors.every((c) => c.free === null)));
  const trip = await saved.between("Hyderabad", "Bengaluru");
  assert.ok(trip.stations.length > 50 && trip.distanceKm > 570 && trip.distanceKm < 630);
  const kms = trip.stations.map((s) => s.kmFromStart!);
  assert.deepEqual(kms, [...kms].sort((a, b) => a - b));
  assert.equal((await saved.byId(near[0]!.id))?.name, near[0]!.name);
  assert.equal(near[0]!.kmFromStart, null);
  const brand = await saved.near("zeon");
  assert.ok(brand.length > 20 && brand.every((s) => s.kmAway === null && /zeon/i.test(`${s.name} ${s.operator}`)));
  assert.ok((await saved.between("12.97,77.59", "Kochi")).stations.length > 50);
  await assert.rejects(saved.near("Atlantis"), /does not know/);
});

test("pretend Google: works through the real Google code, and is never passed off as real", async () => {
  let time = Date.parse("2026-12-31T09:00:00Z"), spent = 0;
  const source = new GoogleSource({ key: "pretend", budget: { spend: (n) => { spent += n; } }, pretend: mockGoogle("data", saved, () => time) });
  const app = await listen(createServer(createApp({ sources: [source, saved], budget: new DailyBudget(1, join(mkdtempSync(join(tmpdir(), "av-")), "u.json")), perMinute: 100 })));
  const get = async (p: string) => (await fetch(app + p)).json() as Promise<any>;
  const near = await get("/api/stations/near?place=Madhapur, Hyderabad");
  assert.ok(near.stations.length >= 15);
  assert.deepEqual([near.pretend, near.live, near.source], [true, true, "demo"]);
  assert.doesNotMatch(near.attribution, /^Google/);
  assert.ok(near.stations.every((s: any) => /^Demo /.test(s.name) && /^Demo /.test(s.operator) && s.rating >= 3 && s.kmAway !== null && s.source === "demo" && s.mapsUrl === null && s.position));
  for (const s of near.stations) for (const c of s.connectors) assert.ok(c.free === null || (c.free >= 0 && c.free + c.outOfService <= c.total));
  assert.ok(near.stations.some((s: any) => s.hasLiveStatus));

  // The test network lists the same chargers, so these stations can be charged at.
  const mock = mockGoogle("data", saved, () => time);
  for (const s of near.stations.filter((x: any) => x.hasLiveStatus)) { const c = mock.station(s.id)!.connectors; assert.equal(c.length, s.connectors.reduce((n: number, x: any) => n + x.total, 0)); assert.equal(c.filter((x) => x.status === "free").length, s.connectors.reduce((n: number, x: any) => n + x.free, 0)); }

  // The same station keeps its name and place while its free count moves.
  const live = near.stations.filter((s: any) => s.hasLiveStatus), later = [];
  time += 20 * 60_000;
  for (const s of live) { const n = (await get(`/api/stations/demo/${s.id}`)).station; assert.deepEqual([n.name, n.position, n.connectors.map((c: any) => c.total)], [s.name, s.position, s.connectors.map((c: any) => c.total)]); later.push(n.connectors[0].free); }
  assert.notDeepEqual(later, live.map((s: any) => s.connectors[0].free));

  const trip = await get("/api/stations/between?from=Hyderabad&to=Bengaluru"), kms = trip.stations.map((s: any) => s.kmFromStart);
  assert.ok(trip.stations.length > 30 && trip.distanceKm > 500 && trip.driveMinutes > 400 && trip.ends.length === 2);
  assert.deepEqual(kms, [...kms].sort((a, b) => a - b));
  assert.ok(kms.at(-1) > trip.distanceKm * 0.85 && trip.stations.every((s: any) => s.detourKm >= 0 && s.detourKm < 25));
  const me = await get("/api/stations/near?lat=19.0760&lng=72.8777");
  assert.ok(me.stations.length > 3 && me.stations[0].kmAway < 10);
  assert.ok(me.stations.every((s: any) => s.position.lng > 72.75), "no stations in the sea");
  assert.equal((await get("/api/stations/near?place=Atlantis")).stations.length, 0);
  assert.equal((await get("/api/stations/demo/demo_1_1")).error, "no_station");
  assert.ok(spent > 0);
  const plain = mockGoogle("data", saved);
  assert.equal((await plain("http://x/v1/places:searchText", { method: "POST", body: "{}" })).status, 403);
  assert.equal((await plain("http://x/v1/places:searchText", { method: "POST", headers: { "X-Goog-Api-Key": "a" }, body: "{}" })).status, 400);
});
