import type { Session, Station, Vehicle } from "./types.ts";

/** Server amounts are whole paise. */
export const rupees = (paise: number) => {
  const [r, p] = (Math.abs(paise) / 100).toFixed(2).split(".") as [string, string];
  const head = r.slice(0, -3).replace(/\B(?=(\d{2})+$)/g, ",");
  return `${paise < 0 ? "-" : ""}₹${head ? `${head},` : ""}${r.slice(-3)}.${p}`;
};
export const kwh = (wh: number) => (wh / 1000).toFixed(2);
export const isOver = (s: Session) => s.state === "finished" || s.state === "failed";

export const OLD_AFTER_MIN = 120;
/** Keep this much battery in hand when judging whether a charger can be reached. */
export const RESERVE = 15;

export function ago(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.floor(m / 60)} h ago`;
  const d = Math.floor(m / 1440);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}

export const duration = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`);

export type Status = { text: string; detail: string | null; tone: "good" | "warn" | "none" };

/** Never says "free" unless the source gave a count, and always says how old the count is. */
export function status(s: Station, now = Date.now()): Status {
  if (s.temporarilyClosed) return { text: "Temporarily closed", detail: null, tone: "warn" };
  const known = s.connectors.filter((c) => c.free !== null);
  if (!known.length) return { text: "Live status not shared", detail: null, tone: "none" };
  const free = known.reduce((n, c) => n + (c.free ?? 0), 0);
  const total = known.reduce((n, c) => n + c.total, 0);
  const times = known.map((c) => c.updatedAt);
  const oldest = times.every((t): t is string => t !== null) ? times.sort()[0]! : null;
  const old = !oldest || now - Date.parse(oldest) > OLD_AFTER_MIN * 60_000;
  return { text: `${free} of ${total} free`, detail: oldest ? `updated ${ago(oldest, now)}` : "update time not given", tone: free && !old ? "good" : "warn" };
}

export function topKw(s: Station): number | null {
  const k = Math.max(0, ...s.connectors.map((c) => c.maxKw ?? 0));
  return k || null;
}

/** null when the station's connectors are not known, so the app does not guess. */
export function fits(s: Station, v: Vehicle | null): boolean | null {
  if (!v) return null;
  const known = s.connectors.filter((c) => c.type !== "Other");
  if (known.some((c) => v.connectors.includes(c.type))) return true;
  return known.length && known.length === s.connectors.length ? false : null;
}

export function batteryOnArrival(km: number | null, v: Vehicle | null, start: number): number | null {
  return v && km !== null ? Math.round(start - (km / v.rangeKm) * 100) : null;
}

export type Filter = "free" | "fast" | "ultra" | "ac" | "dc" | "fits";
export const FILTERS: [Filter, string][] = [["free", "Free now"], ["fast", "Fast, 50 kW+"], ["ultra", "Ultra fast, 120 kW+"], ["ac", "AC"], ["dc", "DC"], ["fits", "Fits my car"]];
export const isAc = (type: string) => type === "Type 2" || type === "Type 1" || /socket|IEC 60309/i.test(type);
const isDc = (type: string) => /CCS|CHAdeMO|GB\/T/.test(type);
export function applyFilters(list: Station[], on: Filter[], v: Vehicle | null): Station[] {
  return list.filter((s) =>
    (!on.includes("free") || s.connectors.some((c) => (c.free ?? 0) > 0)) &&
    (!on.includes("fast") || (topKw(s) ?? 0) >= 50) &&
    (!on.includes("ultra") || (topKw(s) ?? 0) >= 120) &&
    (!on.includes("ac") || s.connectors.some((c) => isAc(c.type))) &&
    (!on.includes("dc") || s.connectors.some((c) => isDc(c.type))) &&
    (!on.includes("fits") || fits(s, v) === true));
}

export interface Totals { charges: number; wh: number; paise: number; months: { key: string; paise: number; wh: number }[]; networks: { name: string; wh: number }[] }
/** Adds up finished charges. Months are in the phone's own time zone, oldest first. */
export function totals(list: Session[]): Totals {
  const months = new Map<string, { paise: number; wh: number }>(), nets = new Map<string, number>();
  const done = list.filter((s) => s.state === "finished");
  for (const s of done) {
    const d = new Date(s.endedAt ?? s.createdAt), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, m = months.get(key) ?? { paise: 0, wh: 0 };
    months.set(key, { paise: m.paise + s.totalPaise, wh: m.wh + s.wh });
    nets.set(s.networkName, (nets.get(s.networkName) ?? 0) + s.wh);
  }
  return {
    charges: done.length, wh: done.reduce((n, s) => n + s.wh, 0), paise: done.reduce((n, s) => n + s.totalPaise, 0),
    months: [...months].map(([key, v]) => ({ key, ...v })).sort((a, b) => a.key.localeCompare(b.key)).slice(-6),
    networks: [...nets].map(([name, wh]) => ({ name, wh })).sort((a, b) => b.wh - a.wh),
  };
}

/** Minutes to charge from one level to another. Charging slows down above 80%. null when the car's details are not known. */
export function chargeMinutes(v: Vehicle, kw: number, ac: boolean, from: number, to: number): number | null {
  const car = ac ? v.acKw : v.dcKw;
  if (!v.batteryKwh || !car || kw <= 0) return null;
  let h = 0;
  for (let p = from; p < to; p++) h += v.batteryKwh / 100 / (Math.min(kw, car) * (p < 80 ? 1 : Math.max(0.25, 1 - (p - 80) / 25)));
  return Math.round(h * 60);
}

export interface Stop { station: Station; km: number; arrive: number; leave: number; minutes: number | null }
export interface Plan { stops: Stop[]; arrive: number | null }
/** Fewest stops: drive to the furthest charger that fits while keeping the reserve, then charge to 80%. arrive is null when it cannot be done. */
export function planStops(list: Station[], distance: number, v: Vehicle, start: number): Plan {
  const usable = list.filter((s) => s.kmFromStart !== null && !s.temporarilyClosed && fits(s, v) === true && s.connectors.some((c) => (c.maxKw ?? 0) >= 50 && v.connectors.includes(c.type)));
  const use = (km: number) => (km / v.rangeKm) * 100, stops: Stop[] = [];
  let at = 0, level = start;
  while (stops.length < 15) {
    if (level - use(distance - at) >= RESERVE) return { stops, arrive: Math.round(level - use(distance - at)) };
    const next = usable.filter((s) => s.kmFromStart! > at + 1 && level - use(s.kmFromStart! - at) >= RESERVE).sort((a, b) => a.kmFromStart! - b.kmFromStart!).at(-1);
    if (!next) break;
    const arrive = Math.round(level - use(next.kmFromStart! - at)), leave = Math.max(80, arrive);
    if (leave === arrive) break;
    const kw = Math.max(...next.connectors.filter((c) => v.connectors.includes(c.type)).map((c) => c.maxKw ?? 0));
    stops.push({ station: next, km: next.kmFromStart!, arrive, leave, minutes: chargeMinutes(v, kw, false, arrive, leave) });
    at = next.kmFromStart!;
    level = leave;
  }
  return { stops, arrive: null };
}

/** The amount that pays for this much energy, rounded up so the charge does not stop just short. */
export const paiseFor = (wh: number, paisePerKwh: number, gstPercent = 18) => Math.ceil((wh * paisePerKwh * (100 + gstPercent)) / 100_000);
/** Against a petrol car: 6.5 km per kWh, 150 g/km for petrol, 0.71 kg per kWh for grid power. */
export const co2Kg = (wh: number) => Math.round((wh / 1000) * 0.265);

/** People type prices freely ("19/kWh", "Rs 17.99/Kw"). Only a clear single price per kWh is used. */
export function reportedRate(s: Station): number | null {
  const n = s.reportedPrice?.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  return n.length === 1 && n[0]! >= 5 && n[0]! <= 60 ? n[0]! : null;
}
/** A rough drive in and around a city. */
export const driveMinutes = (km: number) => Math.max(2, Math.round((km / 28) * 60));

/** A station known to have a free charger comes before one that does not say. The station that costs the driver least: drive time, plus time to charge 20 to 80%, plus the price. */
export function bestMatch(list: Station[], v: Vehicle | null): Station | null {
  let best: { s: Station; score: number } | null = null;
  for (const s of list) {
    const plugs = s.connectors.filter((c) => (c.maxKw ?? 0) >= 25 && (v ? v.connectors.includes(c.type) : c.type === "CCS2") && c.free !== 0);
    if (s.kmAway === null || s.temporarilyClosed || !plugs.length) continue;
    const kw = Math.min(Math.max(...plugs.map((c) => c.maxKw!)), v?.dcKw ?? 60), score = driveMinutes(s.kmAway) + ((v?.batteryKwh ?? 40) * 0.6 * 60) / kw + (reportedRate(s) ?? 22) * 1.5 + (s.connectors.some((c) => c.free) ? 0 : 15);
    if (!best || score < best.score) best = { s, score };
  }
  return best?.s ?? null;
}

/** Free chargers, only when the source gave a count. */
export function freeOf(s: Station): { free: number; total: number } | null {
  const known = s.connectors.filter((c) => c.free !== null);
  return known.length ? { free: known.reduce((n, c) => n + c.free!, 0), total: known.reduce((n, c) => n + c.total, 0) } : null;
}
/** "DC 60-120 kW", or the AC power when there is no DC charger. */
export function kwText(s: Station): string | null {
  const kw = (l: Station["connectors"]) => [...new Set(l.flatMap((c) => (c.maxKw ? [Math.round(c.maxKw * 10) / 10] : [])))].sort((a, b) => a - b);
  const dc = kw(s.connectors.filter((c) => isDc(c.type))), l = dc.length ? dc : kw(s.connectors.filter((c) => isAc(c.type))), all = l.length ? l : kw(s.connectors);
  return all.length ? `${dc.length ? "DC " : l.length ? "AC " : ""}${all.length > 1 ? `${all[0]}-${all.at(-1)}` : all[0]} kW` : null;
}
/** The cheapest station of each network, cheapest first. Stations without a clear price are left out. */
export function comparePrices(list: Station[]): { station: Station; rate: number }[] {
  const best = new Map<string, { station: Station; rate: number }>();
  for (const station of list) {
    const rate = reportedRate(station), key = station.operator ?? station.name, old = best.get(key);
    if (rate !== null && !station.temporarilyClosed && (!old || rate < old.rate || (rate === old.rate && (station.kmAway ?? 1e9) < (old.station.kmAway ?? 1e9)))) best.set(key, { station, rate });
  }
  return [...best.values()].sort((a, b) => a.rate - b.rate || (a.station.kmAway ?? 0) - (b.station.kmAway ?? 0));
}
/** Charges from this month or the last three months, by the phone's own calendar. */
export function within(list: Session[], span: "all" | "month" | "three", now = new Date()): Session[] {
  if (span === "all") return list;
  const from = new Date(now.getFullYear(), now.getMonth() - (span === "three" ? 2 : 0), 1).getTime();
  return list.filter((s) => Date.parse(s.createdAt) >= from);
}
/** Minutes until the paid amount is delivered, from how fast it has gone so far. null until that is known. */
export function minutesLeft(s: Session, now = Date.now()): number | null {
  const goal = (s.holdPaise * 100_000) / (s.paisePerKwh * (100 + s.gstPercent)), ran = s.startedAt ? now - Date.parse(s.startedAt) : 0;
  return s.wh > 0 && ran > 3000 ? Math.max(0, ((goal - s.wh) / s.wh) * ran) / 60_000 : null;
}
