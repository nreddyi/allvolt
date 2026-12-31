import type { DailyBudget } from "../budget.ts";
import { decode, encode, km, split } from "../polyline.ts";
import { AppError, asPosition, type Connector, type Position, type RouteResult, type Station, type StationSource } from "../types.ts";

const TYPES: Record<string, string> = {
  EV_CONNECTOR_TYPE_CCS_COMBO_2: "CCS2",
  EV_CONNECTOR_TYPE_CCS_COMBO_1: "CCS1",
  EV_CONNECTOR_TYPE_TYPE_2: "Type 2",
  EV_CONNECTOR_TYPE_CHADEMO: "CHAdeMO",
  EV_CONNECTOR_TYPE_J1772: "Type 1",
  EV_CONNECTOR_TYPE_TESLA: "Tesla",
  EV_CONNECTOR_TYPE_UNSPECIFIED_GB_T: "GB/T",
  EV_CONNECTOR_TYPE_UNSPECIFIED_WALL_OUTLET: "Wall socket",
};

// Ask only for what the app shows. The charger field decides the price of the request.
const PLACE_FIELDS = ["id", "displayName", "formattedAddress", "location", "googleMapsUri", "businessStatus", "attributions", "evChargeOptions", "rating", "userRatingCount", "regularOpeningHours", "restroom", "parkingOptions"];
/** Not Google fields. Only the pretend Google has them, so the screens for networks and prices can be tried. */
const DEMO_FIELDS = ["demoNetwork", "demoPrice", "demoKm"];

interface GooglePlace {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  googleMapsUri?: string;
  businessStatus?: string;
  attributions?: { provider?: string }[];
  rating?: number;
  userRatingCount?: number;
  regularOpeningHours?: { periods?: { open?: object; close?: object }[] };
  restroom?: boolean;
  parkingOptions?: Record<string, boolean>;
  demoNetwork?: string; demoPrice?: number; demoKm?: number;
  evChargeOptions?: {
    connectorAggregation?: {
      type?: string; maxChargeRateKw?: number; count?: number;
      availableCount?: number; outOfServiceCount?: number; availabilityLastUpdateTime?: string;
    }[];
  };
}
interface Leg { distanceMeters?: number }
interface SearchReply { places?: GooglePlace[]; routingSummaries?: { legs?: Leg[] }[] }
interface RouteReply { routes?: { distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string } }[] }

export interface GoogleOptions {
  key: string;
  budget: Pick<DailyBudget, "spend">;
  /** Answers in place of Google, with made-up stations. See mockGoogle.ts. */
  pretend?: (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<Response>;
  /** Only the tests change these. */
  placesUrl?: string;
  routesUrl?: string;
}

/**
 * Live data from Google Maps Platform.
 * Google's terms do not allow its results to be stored, so nothing here is cached.
 */
export class GoogleSource implements StationSource {
  id: string;
  attribution: string;
  live = true;
  pretend: boolean;
  notice: string | null;

  constructor(private o: GoogleOptions) {
    this.pretend = !!o.pretend;
    this.id = o.pretend ? "demo" : "google";
    // Made-up stations are never credited to Google.
    this.attribution = o.pretend ? "a pretend Google Maps, made for testing" : "Google Maps";
    this.notice = o.pretend ? "These stations are made up. Do not drive to them." : null;
  }

  private get fields() { return this.pretend ? [...PLACE_FIELDS, ...DEMO_FIELDS] : PLACE_FIELDS; }
  private get many() { return this.fields.map((f) => `places.${f}`).join(","); }

  async near(place: string | Position): Promise<Station[]> {
    this.o.budget.spend(1);
    const r = await this.search(
      typeof place === "string"
        ? { textQuery: `EV charging station near ${place}` }
        : {
            textQuery: "EV charging station",
            rankPreference: "DISTANCE",
            locationBias: { circle: { center: { latitude: place.lat, longitude: place.lng }, radius: 10_000 } },
          },
      this.many,
    );
    return (r.places ?? []).filter(isOpen).map((p) => ({
      ...this.station(p),
      kmAway: typeof place !== "string" && p.location ? round(km([place.lat, place.lng], [p.location.latitude, p.location.longitude]) * 1.2) : p.demoKm ?? null,
    }));
  }

  async byId(id: string): Promise<Station | null> {
    if (!/^[\w-]{5,300}$/.test(id)) return null;
    this.o.budget.spend(1);
    try {
      const p = await this.call<GooglePlace>(`${this.o.placesUrl ?? "https://places.googleapis.com"}/v1/places/${id}`, null, this.fields.join(","));
      return isOpen(p) ? this.station(p) : null;
    } catch (e) {
      if (e instanceof AppError && e.code === "bad_place") return null;
      throw e;
    }
  }

  async between(from: string, to: string): Promise<RouteResult> {
    this.o.budget.spend(1);
    const reply = await this.call<RouteReply>(
      `${this.o.routesUrl ?? "https://routes.googleapis.com"}/directions/v2:computeRoutes`,
      { origin: waypoint(from), destination: waypoint(to), travelMode: "DRIVE", routingPreference: "TRAFFIC_UNAWARE", regionCode: "in" },
      "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
    );
    const route = reply.routes?.[0];
    const line = route?.polyline?.encodedPolyline;
    if (!route || !line) throw new AppError(404, "no_route", "No driving route was found between those places.");
    const distanceKm = (route.distanceMeters ?? 0) / 1000;

    // One search returns at most 20 stations, so a long route is searched in up to 4 pieces.
    const pieces = split(decode(line), Math.min(4, Math.max(1, Math.ceil(distanceKm / 150))));
    this.o.budget.spend(pieces.length);
    const found = await Promise.all(pieces.map(async (piece) => {
      const r = await this.search(
        { textQuery: "EV charging station", searchAlongRouteParameters: { polyline: { encodedPolyline: encode(piece.points) } } },
        `${this.many},routingSummaries`,
      );
      return (r.places ?? []).map((p, i) => {
        const [a, b] = r.routingSummaries?.[i]?.legs ?? [];
        const s = this.station(p);
        if (a?.distanceMeters !== undefined) {
          s.kmFromStart = round(piece.startShare * distanceKm + a.distanceMeters / 1000);
          if (b?.distanceMeters !== undefined) {
            s.detourKm = round(Math.max(0, (a.distanceMeters + b.distanceMeters) / 1000 - piece.share * distanceKm));
          }
        }
        return { p, s };
      });
    }));

    const byId = new Map<string, Station>();
    for (const { p, s } of found.flat()) {
      const old = byId.get(s.id);
      if (isOpen(p) && (!old || (s.detourKm ?? Infinity) < (old.detourKm ?? Infinity))) byId.set(s.id, s);
    }
    const stations = [...byId.values()].sort((x, y) => (x.kmFromStart ?? Infinity) - (y.kmFromStart ?? Infinity));
    const points = decode(line), end = ([lat, lng]: [number, number]) => ({ lat, lng });
    return { distanceKm: round(distanceKm), driveMinutes: Math.round(parseInt(route.duration ?? "0", 10) / 60), stations, ends: this.pretend ? [end(points[0]!), end(points.at(-1)!)] : null };
  }

  /** Google's own positions may only be drawn on a Google map, so they stay here. Made-up ones may be drawn on ours. */
  private station(p: GooglePlace): Station {
    return { ...toStation(p), source: this.id, position: this.pretend && p.location ? { lat: p.location.latitude, lng: p.location.longitude } : null };
  }

  private search(body: object, fields: string): Promise<SearchReply> {
    return this.call<SearchReply>(
      `${this.o.placesUrl ?? "https://places.googleapis.com"}/v1/places:searchText`,
      { includedType: "electric_vehicle_charging_station", strictTypeFiltering: true, regionCode: "IN", languageCode: "en", pageSize: 20, ...body },
      fields,
    );
  }

  private async call<T>(url: string, body: object | null, fields: string): Promise<T> {
    let res: Response;
    try {
      res = await (this.o.pretend ?? fetch)(url, {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": this.o.key, "X-Goog-FieldMask": fields },
        ...(body && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(12_000),
      });
    } catch (e) {
      console.error("Google could not be reached:", e instanceof Error ? e.message : e);
      throw new AppError(502, "unreachable", "Google Maps could not be reached. Try again in a moment.");
    }
    if (res.ok) return (await res.json()) as T;
    // The full reason goes to your terminal only. It never contains the key.
    const detail = await res.json().then((j) => j?.error?.message, () => "") as string;
    console.error(`Google refused the request (${res.status}): ${String(detail ?? "").replaceAll(this.o.key, "[key]")}`);
    if (res.status === 401 || res.status === 403 || /api key/i.test(detail ?? "")) {
      throw new AppError(502, "key_problem", "Google refused the API key. The reason is in the server's terminal window.");
    }
    if (res.status === 429) throw new AppError(429, "google_quota", "Google's request limit was reached. Try again later.");
    if (res.status === 400 || res.status === 404) throw new AppError(400, "bad_place", "Google did not understand that place. Try adding the city name.");
    throw new AppError(502, "google_error", "Google Maps had a problem. Try again in a moment.");
  }
}

function waypoint(text: string) {
  const at = asPosition(text);
  return at ? { location: { latLng: { latitude: at.lat, longitude: at.lng } } } : { address: text };
}
const round = (n: number) => Math.round(n * 10) / 10;
const isOpen = (p: GooglePlace) => p.businessStatus !== "CLOSED_PERMANENTLY" && p.businessStatus !== "FUTURE_OPENING";

function toStation(p: GooglePlace): Station {
  const connectors: Connector[] = (p.evChargeOptions?.connectorAggregation ?? []).map((c) => ({
    type: TYPES[c.type ?? ""] ?? "Other",
    maxKw: c.maxChargeRateKw ?? null,
    total: c.count ?? 0,
    free: c.availableCount ?? null,
    outOfService: c.outOfServiceCount ?? null,
    updatedAt: c.availabilityLastUpdateTime ?? null,
  }));
  return {
    source: "google",
    id: p.id,
    operator: p.demoNetwork ?? null,
    position: null,
    kmAway: null,
    name: p.displayName?.text ?? "Unnamed station",
    address: p.formattedAddress ?? "",
    mapsUrl: p.googleMapsUri ?? null,
    reportedPrice: p.demoPrice ? `${p.demoPrice}/kWh` : null,
    lastChecked: null,
    temporarilyClosed: p.businessStatus === "CLOSED_TEMPORARILY",
    connectors,
    hasLiveStatus: connectors.some((c) => c.free !== null),
    kmFromStart: null,
    detourKm: null,
    rating: p.rating ?? null,
    reviews: p.userRatingCount ?? null,
    facilities: {
      // Google shows "always open" as one period that never closes.
      open24: p.regularOpeningHours?.periods ? p.regularOpeningHours.periods.length === 1 && !p.regularOpeningHours.periods[0]!.close : null,
      parking: p.parkingOptions ? Object.values(p.parkingOptions).some(Boolean) : null,
      restroom: p.restroom ?? null,
    },
    credits: (p.attributions ?? []).flatMap((a) => (a.provider ? [a.provider] : [])),
  };
}
