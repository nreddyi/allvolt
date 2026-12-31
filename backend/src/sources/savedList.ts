import { readFileSync } from "node:fs";
import { km, type Point } from "../polyline.ts";
import { AppError, asPosition, type Position, type RouteResult, type Station, type StationSource } from "../types.ts";

interface Row { station: Station; at: Point; town: string; search: string }
interface City { name: string; lat: number; lng: number; state: string }

const NEAR_KM = 50;
const ROUTE_KM = 25;
/** Roads are longer than a straight line. Better to guess a little high, because people plan their battery with this. */
const ROAD = 1.2;
const norm = (s: string) => s.trim().toLowerCase();

/**
 * Real station names and places from Open Charge Map (CC BY 4.0), stored with the server.
 * Used until a live source is set up. It never claims to know whether a charger is free.
 */
export class SavedListSource implements StationSource {
  id = "saved";
  attribution = "Open Charge Map contributors, CC BY 4.0";
  live = false;
  notice = "Saved list, not live. Some stations are missing or out of date, and distances are rough estimates.";
  private rows: Row[];
  private cities: City[];

  constructor(dataDir: string) {
    this.cities = JSON.parse(readFileSync(`${dataDir}/cities.json`, "utf8"));
    const raw: any[][] = JSON.parse(readFileSync(`${dataDir}/stations.json`, "utf8"));
    this.rows = raw.map(([id, name, operator, address, town, state, lat, lng, connectors, price, checked, status]) => ({
      at: [lat, lng],
      town: norm(town),
      search: norm(`${name} ${operator} ${address} ${town}`),
      station: {
        source: this.id,
        id: String(id),
        name,
        operator: operator || null,
        position: { lat, lng },
        kmAway: null,
        address: [address, town, state].filter((x, i, all) => x && all.indexOf(x) === i).join(", "),
        mapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
        reportedPrice: price || null,
        lastChecked: checked || null,
        temporarilyClosed: status === "Temporarily closed",
        connectors: connectors.map(([type, kw, count]: [string, number, number]) => ({
          type, maxKw: kw || null, total: count, free: null, outOfService: null, updatedAt: null,
        })),
        hasLiveStatus: false,
        kmFromStart: null,
        detourKm: null,
        rating: null,
        reviews: null,
        facilities: { open24: null, parking: null, restroom: null },
        credits: [],
      },
    }));
  }

  async near(place: string | Position): Promise<Station[]> {
    let centre: Point;
    try {
      centre = typeof place === "string" ? this.locate(place) : [place.lat, place.lng];
    } catch (e) {
      // Not a place we know, so it may be the name of a station or a charging company.
      const words = norm(String(place)).split(/\s+/), found = this.rows.filter((r) => words.every((w) => r.search.includes(w))).slice(0, 60);
      if (!found.length) throw e;
      return found.map((r) => r.station);
    }
    return this.rows
      .map((r) => ({ r, d: km(centre, r.at) }))
      .filter((x) => x.d <= NEAR_KM)
      .sort((a, b) => a.d - b.d)
      .slice(0, 40)
      .map((x) => ({ ...x.r.station, kmAway: Math.round(x.d * ROAD * 10) / 10 }));
  }

  async between(from: string, to: string): Promise<RouteResult> {
    const a = this.locate(from), b = this.locate(to);
    const length = km(a, b);
    if (length < 1) throw new AppError(400, "same_place", "The saved list cannot tell those two places apart. Choose places in different towns.");
    const shrink = Math.cos((a[0] * Math.PI) / 180);
    const dx = (b[1] - a[1]) * shrink, dy = b[0] - a[0];
    const stations = this.rows.flatMap(({ station, at }) => {
      const share = Math.max(0, Math.min(1, ((at[1] - a[1]) * shrink * dx + (at[0] - a[0]) * dy) / (dx * dx + dy * dy)));
      const off = km(at, [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]);
      return off <= ROUTE_KM ? [{ ...station, kmFromStart: Math.round(share * length * ROAD) }] : [];
    });
    stations.sort((x, y) => x.kmFromStart - y.kmFromStart);
    return { distanceKm: Math.round(length * ROAD), driveMinutes: null, stations, ends: [{ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] }] };
  }

  async byId(id: string): Promise<Station | null> {
    return this.rows.find((r) => r.station.id === id)?.station ?? null;
  }

  /** "Madhapur, Hyderabad" tries Madhapur first, then Hyderabad. */
  locate(text: string): Point {
    const at = asPosition(text);
    if (at) return [at.lat, at.lng];
    for (const part of text.split(",").map(norm).filter(Boolean)) {
      const city = this.cities.find((c) => norm(c.name) === part);
      if (city) return [city.lat, city.lng];
      const here = this.rows.filter((r) => r.town === part);
      if (here.length) return [avg(here.map((r) => r.at[0])), avg(here.map((r) => r.at[1]))];
    }
    throw new AppError(404, "unknown_place", `The saved list does not know "${text}". Try a nearby city, or a station or company name.`);
  }
}

const avg = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;
