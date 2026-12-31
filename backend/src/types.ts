/** One group of identical connectors at a station. null means the source did not say. */
export interface Connector {
  type: string;
  maxKw: number | null;
  total: number;
  free: number | null;
  outOfService: number | null;
  /** When the source last updated the free count (ISO time). */
  updatedAt: string | null;
}

export interface Station {
  source: string;
  id: string;
  name: string;
  operator: string | null;
  address: string;
  mapsUrl: string | null;
  /** Only from sources that allow their stations on our own map. Google does not. */
  position: Position | null;
  /** Price as people reported it. Not a tariff to charge money against. */
  reportedPrice: string | null;
  /** When somebody last checked that this station exists (YYYY-MM-DD). */
  lastChecked: string | null;
  temporarilyClosed: boolean;
  connectors: Connector[];
  /** True only when the source gave a free count for at least one connector. */
  hasLiveStatus: boolean;
  /** Set only for searches near a place. */
  kmAway: number | null;
  /** Set only for route searches. */
  kmFromStart: number | null;
  detourKm: number | null;
  /** Out of 5, and from how many people. */
  rating: number | null;
  reviews: number | null;
  /** null means the source did not say. */
  facilities: { open24: boolean | null; parking: boolean | null; restroom: boolean | null };
  /** Other data providers that must be credited beside this station. */
  credits: string[];
}

export interface Position { lat: number; lng: number }

export interface RouteResult {
  distanceKm: number;
  /** null when the source cannot work out a driving time. */
  driveMinutes: number | null;
  stations: Station[];
  /** Start and end, for drawing. null when the source may not be drawn on our map. */
  ends: [Position, Position] | null;
}

/**
 * Every source of live data (Google today, a charging network's OCPI feed later)
 * implements this. The web server and the app never need to know which one it is.
 */
export interface StationSource {
  id: string;
  /** Text the app must show next to the results. */
  attribution: string;
  /** Whether this source can report free and busy chargers. */
  live: boolean;
  /** True when every station from this source is made up. The app must say so on screen. */
  pretend?: boolean;
  /** Anything a person should know about these results, or null. */
  notice: string | null;
  near(place: string | Position): Promise<Station[]>;
  between(from: string, to: string): Promise<RouteResult>;
  /** null when there is no such station. */
  byId(id: string): Promise<Station | null>;
}

/** "17.44,78.38", as the app sends the phone's own position. */
export function asPosition(text: string): Position | null {
  const m = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)$/), p = m && { lat: Number(m[1]), lng: Number(m[2]) };
  return p && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 ? p : null;
}

/** An error whose message is safe to show to a person using the app. */
export class AppError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}
