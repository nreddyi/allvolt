import type { ChargeConnector, ChargeStation } from "../charging/types.ts";

const TYPES: Record<string, string> = { IEC_62196_T2_COMBO: "CCS2", IEC_62196_T1_COMBO: "CCS1", IEC_62196_T2: "Type 2", IEC_62196_T1: "Type 1", CHADEMO: "CHAdeMO", GBT_DC: "GB/T", GBT_AC: "GB/T AC" };
const id = (evse: string, connector: string) => `${evse}~${connector}`;
export const splitId = (s: string): [string, string] => { const i = s.lastIndexOf("~"); return [s.slice(0, i), s.slice(i + 1)]; };

/** Paise per kWh, or null for a price this app cannot bill exactly (time, parking, minimums, other currencies). */
export function simplePrice(t: any): number | null {
  if (t?.currency !== "INR" || t.min_price || t.max_price || !Array.isArray(t.elements) || t.elements.length !== 1) return null;
  const e = t.elements[0], parts = (e?.price_components ?? []).filter((p: any) => Number(p?.price) !== 0);
  if ((e.restrictions && Object.keys(e.restrictions).length) || parts.length !== 1 || parts[0].type !== "ENERGY") return null;
  const paise = Math.round(Number(parts[0].price) * 100);
  return paise > 0 && paise <= 10_000 ? paise : null;
}

function kw(c: any): number {
  const phases = c.power_type === "AC_3_PHASE" ? 3 : 1;
  const w = Number(c.max_electric_power) || Number(c.max_voltage) * Number(c.max_amperage) * phases;
  return Number.isFinite(w) && w > 0 ? Math.round(w / 100) / 10 : 0;
}

/** Their locations in our shape. Chargers we cannot bill or start are counted and left out. */
export function toStations(locations: any[], tariffs: any[]): { stations: ChargeStation[]; left: { price: number; start: number } } {
  const price = new Map(tariffs.map((t) => [t?.id, simplePrice(t)])), left = { price: 0, start: 0 };
  const stations = locations.flatMap((l): ChargeStation[] => {
    if (!l?.id || l.publish === false) return [];
    const connectors = (l.evses ?? []).flatMap((e: any) => e?.status === "REMOVED" ? [] : (e.connectors ?? []).flatMap((c: any): ChargeConnector[] => {
      const paise = c?.tariff_ids?.length === 1 ? price.get(c.tariff_ids[0]) ?? null : null;
      if (!(e.capabilities ?? []).includes("REMOTE_START_STOP_CAPABLE")) { left.start++; return []; }
      if (paise === null || !kw(c)) { left.price++; return []; }
      return [{
        id: id(String(e.uid), String(c.id)), label: String(e.physical_reference ?? e.evse_id ?? e.uid).slice(0, 60), type: TYPES[c.standard] ?? "Other", kw: kw(c),
        status: e.status === "AVAILABLE" ? "free" : ["CHARGING", "BLOCKED", "RESERVED"].includes(e.status) ? "busy" : "broken", paisePerKwh: paise,
      }];
    }));
    return connectors.length ? [{ id: String(l.id), name: String(l.name ?? l.address ?? l.id).slice(0, 80), address: [l.address, l.city].filter(Boolean).join(", ").slice(0, 160), connectors }] : [];
  });
  return { stations, left };
}
