import { readFileSync } from "node:fs";
import { decode, encode, km, type Point } from "./polyline.ts";
import type { SavedListSource } from "./sources/savedList.ts";
import { AppError } from "./types.ts";

/**
 * A pretend Google Maps Platform, for building and showing the app without a key.
 * It answers the three requests GoogleSource makes, in Google's format. Every station is made up and says "Demo" in its name.
 * Each station is worked out from its place on a grid, so nothing is stored and the same id always gives the same station.
 */
const CELL = 0.04, ROAD = 1.2;
const AREAS = ["Ring Road", "Bus Stand", "Station Road", "Market", "Tech Park", "Airport Road", "Mall", "Lake View", "Old Town", "Bypass", "Stadium", "Temple Road"];
const KINDS: [type: string, kw: number][] = [["CCS_COMBO_2", 60], ["CCS_COMBO_2", 30], ["CCS_COMBO_2", 120], ["CCS_COMBO_2", 240], ["CHADEMO", 50]];

interface City { name: string; lat: number; lng: number; state: string }
interface Demo { at: Point; place: Record<string, unknown> }

/** The same numbers always give the same answer between 0 and 1. */
function luck(...n: number[]): number {
  let h = 2166136261;
  for (const x of n) { h = Math.imul(h ^ x, 16777619); h = Math.imul(h ^ (h >>> 13), 1540483477); h ^= h >>> 15; }
  return (h >>> 0) / 4294967296;
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fail = (status: number, state: string, message: string) => json(status, { error: { code: status, message, status: state } });

export function mockGoogle(dataDir: string, places: Pick<SavedListSource, "locate">, now = () => Date.now()) {
  const cities: City[] = JSON.parse(readFileSync(`${dataDir}/cities.json`, "utf8")), sea: Point[][] = JSON.parse(readFileSync(`${dataDir}/sea.json`, "utf8"));
  // An island is a shape inside the sea shape, so an even number of shapes around a point means land.
  const wet = ([y, x]: Point) => sea.filter((s) => s.reduce((on, [y1, x1], i) => { const [y2, x2] = s[(i || s.length) - 1]!; return (y1 > y) !== (y2 > y) && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !on : on; }, false)).length % 2 === 1;

  function demo(i: number, j: number): Demo | null {
    const at: Point = [(i + 0.15 + luck(i, j, 1) * 0.7) * CELL, (j + 0.15 + luck(i, j, 2) * 0.7) * CELL];
    let city = cities[0]!, away = Infinity;
    for (const c of cities) { const d = km(at, [c.lat, c.lng]); if (d < away) { away = d; city = c; } }
    // Busier near towns, thin between them, none far outside the country.
    if (away > 150 || luck(i, j, 3) > (away < 20 ? 0.75 : 0.22) || wet(at)) return null;
    const area = away < 20 ? AREAS[Math.floor(luck(i, j, 4) * AREAS.length)]! : "Highway", minute = Math.floor(now() / 60_000);
    const groups = [KINDS[Math.floor(luck(i, j, 5) ** 1.5 * KINDS.length)]!, ...(luck(i, j, 6) < 0.6 ? [["TYPE_2", 7.4] as [string, number]] : [])];
    const shares = luck(i, j, 7) < 0.85; // Google does not know the live status everywhere either.
    return { at, place: {
      id: `demo_${i}_${j}`, displayName: { text: `Demo Charger ${100 + Math.floor(luck(i, j, 8) * 900)}, ${area}`, languageCode: "en" },
      formattedAddress: `${area}, ${away < 20 ? "" : "near "}${city.name}, ${city.state} (made-up address)`,
      location: { latitude: at[0], longitude: at[1] }, businessStatus: luck(i, j, 9) < 0.04 ? "CLOSED_TEMPORARILY" : "OPERATIONAL",
      evChargeOptions: { connectorCount: groups.length, connectorAggregation: groups.map(([type, kw], g) => {
        const count = 1 + Math.floor(luck(i, j, g, 10) * 4), out = luck(i, j, g, 11) < 0.1 ? 1 : 0;
        // Each group changes every few minutes, at its own moment.
        const turn = Math.floor((minute + i + g * 3) / 4), since = ((minute + i + g * 3) % 4 + 4) % 4;
        return { type: `EV_CONNECTOR_TYPE_${type}`, maxChargeRateKw: kw, count, ...(shares && {
          availableCount: Math.floor(luck(i, j, g, turn) * (count - out + 1)), outOfServiceCount: out, availabilityLastUpdateTime: new Date((minute - since) * 60_000).toISOString() }) };
      }) },
    } };
  }
  function around([lat, lng]: Point, radiusKm: number): Demo[] {
    const r = Math.ceil(radiusKm / (CELL * 100)), ci = Math.floor(lat / CELL), cj = Math.floor(lng / CELL), out: Demo[] = [];
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) { const d = demo(i, j); if (d && km(d.at, [lat, lng]) <= radiusKm) out.push(d); }
    return out.sort((a, b) => km(a.at, [lat, lng]) - km(b.at, [lat, lng]));
  }
  const only = (place: Record<string, unknown>, fields: string[]) => Object.fromEntries(Object.entries(place).filter(([k]) => fields.includes(k)));
  const locate = (w: any): Point => (w?.location?.latLng ? [w.location.latLng.latitude, w.location.latLng.longitude] : places.locate(String(w?.address ?? "")));

  /** Same shape as fetch, so GoogleSource can use it in place of the real one. */
  return async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<Response> => {
    const path = new URL(url).pathname, head = new Headers(init.headers), mask = (head.get("X-Goog-FieldMask") ?? "").split(",").filter(Boolean);
    if (!head.get("X-Goog-Api-Key")) return fail(403, "PERMISSION_DENIED", "Method doesn't allow unregistered callers. Send any text as the API key.");
    if (!mask.length) return fail(400, "INVALID_ARGUMENT", "FieldMask is a required parameter.");
    let b: any;
    try { b = init.body ? JSON.parse(init.body) : {}; } catch { return fail(400, "INVALID_ARGUMENT", "The request is not valid JSON."); }

    const one = init.method !== "POST" && path.match(/^\/v1\/places\/demo_(-?\d{1,5})_(-?\d{1,5})$/);
    if (one) { const d = demo(Number(one[1]), Number(one[2])); return d ? json(200, only(d.place, mask)) : fail(404, "NOT_FOUND", "The Place ID is no longer valid."); }
    if (init.method !== "POST") return fail(404, "NOT_FOUND", "Not found.");
    try {
      if (path === "/directions/v2:computeRoutes") {
        const from = locate(b.origin), to = locate(b.destination), length = km(from, to) * ROAD, steps = Math.max(2, Math.ceil(length / 5));
        const line = Array.from({ length: steps + 1 }, (_, n): Point => [from[0] + ((to[0] - from[0]) * n) / steps, from[1] + ((to[1] - from[1]) * n) / steps]);
        return json(200, { routes: [{ distanceMeters: Math.round(length * 1000), duration: `${Math.round((length / 55) * 3600)}s`, polyline: { encodedPolyline: encode(line) } }] });
      }
      if (path !== "/v1/places:searchText") return fail(404, "NOT_FOUND", "Not found.");
      const fields = mask.filter((m) => m.startsWith("places.")).map((m) => m.slice(7)), size = Math.min(20, b.pageSize ?? 20), code = b.searchAlongRouteParameters?.polyline?.encodedPolyline;
      if (code) {
        const line = decode(code), along = [0], best = new Map<unknown, { d: Demo; start: number; off: number }>();
        for (let n = 1; n < line.length; n++) along.push(along[n - 1]! + km(line[n - 1]!, line[n]!));
        line.forEach((p, n) => { for (const d of around(p, 8)) { const off = km(p, d.at), old = best.get(d.place.id); if (!old || off < old.off) best.set(d.place.id, { d, start: along[n]!, off }); } });
        const all = [...best.values()].sort((x, y) => x.start - y.start), every = Math.max(1, all.length / size), chosen = Array.from({ length: Math.min(size, all.length) }, (_, n) => all[Math.floor(n * every)]!);
        const metres = (d: number) => ({ distanceMeters: Math.round(d * ROAD * 1000) });
        return json(200, { places: chosen.map((c) => only(c.d.place, fields)), ...(mask.includes("routingSummaries") && { routingSummaries: chosen.map((c) => ({ legs: [metres(c.start + c.off), metres(along.at(-1)! - c.start + c.off)] })) }) });
      }
      const c = b.locationBias?.circle?.center, at: Point = c ? [c.latitude, c.longitude] : places.locate(String(b.textQuery ?? "").replace(/^.*\bnear /i, ""));
      return json(200, { places: around(at, 15).slice(0, size).map((d) => only(d.place, fields)) });
    } catch (e) {
      // Google also answers a place it cannot find with an empty reply.
      if (e instanceof AppError) return json(200, {});
      throw e;
    }
  };
}
