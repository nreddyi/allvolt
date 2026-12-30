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

export type Filter = "free" | "fast" | "fits";
export function applyFilters(list: Station[], on: Filter[], v: Vehicle | null): Station[] {
  return list.filter((s) =>
    (!on.includes("free") || s.connectors.some((c) => (c.free ?? 0) > 0)) &&
    (!on.includes("fast") || (topKw(s) ?? 0) >= 50) &&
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
