import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { AppError } from "../types.ts";
import type { ChargeConnector, ChargeStation, ChargingNetwork } from "./types.ts";

export const SLOT_MS = 30 * 60_000;
/** A booked charger is kept this long after the slot begins, then anyone may use it. */
export const KEEP_MS = 15 * 60_000;
const DAYS = 7, MOST = 3, DAY_MS = 86_400_000, IST_MS = 5.5 * 3_600_000;

interface Row { id: string; network: string; network_name: string; station_id: string; station_name: string; connector_id: string; connector_label: string; connector_type: string; kw: number; paise_per_kwh: number; start_at: number }
type Find = (network: string, station: string, connector: string) => Promise<{ network: ChargingNetwork; station: ChargeStation; connector: ChargeConnector }>;

/**
 * Half-hour slots on one charger. Only test networks take bookings: a real one must confirm each booking itself
 * (OCPI RESERVE_NOW), and no network has been connected that does.
 */
export class Bookings {
  constructor(private db: DatabaseSync, private find: Find, private now: () => number = Date.now) {}

  /** day is a date in India, YYYY-MM-DD. */
  async slots(networkId: string, stationId: string, connectorId: string, day: string) {
    const from = Date.parse(`${day}T00:00:00+05:30`), today = Math.floor((this.now() + IST_MS) / DAY_MS) * DAY_MS - IST_MS;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !(from >= today && from < today + DAYS * DAY_MS)) throw new AppError(400, "bad_day", `Choose a day in the next ${DAYS} days.`);
    this.allowed((await this.find(networkId, stationId, connectorId)).network);
    const taken = new Set((this.db.prepare("SELECT start_at FROM bookings WHERE network = ? AND station_id = ? AND connector_id = ? AND state = 'booked' AND start_at >= ? AND start_at < ?")
      .all(networkId, stationId, connectorId, from, from + DAY_MS) as { start_at: number }[]).map((r) => r.start_at));
    return Array.from({ length: 48 }, (_, i) => from + i * SLOT_MS).filter((t) => t > this.now()).map((t) => ({ start: new Date(t).toISOString(), free: !taken.has(t) }));
  }

  async book(ownerId: string, q: { network: string; stationId: string; connectorId: string; start: string }) {
    const start = Date.parse(q.start), now = this.now();
    if (!Number.isFinite(start) || start % SLOT_MS || start <= now || start > now + DAYS * DAY_MS) throw new AppError(400, "bad_slot", "That time cannot be booked. Choose another one.");
    const { network, station, connector } = await this.find(q.network, q.stationId, q.connectorId);
    this.allowed(network);
    if (connector.status === "broken") throw new AppError(409, "broken", "This charger is not working. Choose another one.");
    const mine = this.rows(ownerId);
    const same = mine.find((b) => b.start_at === start);
    if (same && same.network === q.network && same.station_id === q.stationId && same.connector_id === q.connectorId) return view(same);
    if (same) throw new AppError(409, "same_time", "You already have a booking at that time.");
    if (mine.length >= MOST) throw new AppError(409, "too_many", `You can hold ${MOST} bookings at a time. Cancel one first.`);
    const id = randomUUID();
    try {
      this.db.prepare(`INSERT INTO bookings (id, owner_id, network, network_name, station_id, station_name, connector_id, connector_label, connector_type, kw, paise_per_kwh, start_at, state, created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'booked',?)`).run(id, ownerId, network.id, network.name, station.id, station.name, connector.id, connector.label, connector.type, connector.kw, connector.paisePerKwh, start, now);
    } catch (e) {
      if (String(e).includes("UNIQUE")) throw new AppError(409, "slot_taken", "Someone else just booked that time. Choose another one.");
      throw e;
    }
    return view(this.rows(ownerId).find((b) => b.id === id)!);
  }

  list(ownerId: string) { return this.rows(ownerId).map(view); }

  cancel(ownerId: string, id: string): void {
    this.db.prepare("UPDATE bookings SET state = 'cancelled' WHERE id = ? AND owner_id = ? AND state = 'booked'").run(id, ownerId);
  }

  /** Stops a charge on a charger that is being kept for somebody else. */
  check(ownerId: string, network: string, station: string, connector: string): void {
    const kept = this.db.prepare("SELECT 1 FROM bookings WHERE network = ? AND station_id = ? AND connector_id = ? AND state = 'booked' AND owner_id <> ? AND start_at <= ? AND start_at > ?")
      .get(network, station, connector, ownerId, this.now(), this.now() - KEEP_MS);
    if (kept) throw new AppError(409, "booked", "This charger is booked by someone else right now. Nothing was held. Choose another one.");
  }
  /** The driver started charging, so their booking for now is done. */
  used(ownerId: string, network: string, station: string, connector: string): void {
    this.db.prepare("UPDATE bookings SET state = 'used' WHERE network = ? AND station_id = ? AND connector_id = ? AND state = 'booked' AND owner_id = ? AND start_at <= ? AND start_at > ?")
      .run(network, station, connector, ownerId, this.now() + KEEP_MS, this.now() - KEEP_MS);
  }

  private allowed(n: ChargingNetwork): void {
    if (!n.test || n.operator) throw new AppError(409, "no_booking", "This network does not take bookings yet.");
  }
  private rows(ownerId: string): Row[] {
    return this.db.prepare("SELECT * FROM bookings WHERE owner_id = ? AND state = 'booked' AND start_at > ? ORDER BY start_at").all(ownerId, this.now() - KEEP_MS) as unknown as Row[];
  }
}

const view = (b: Row) => ({
  id: b.id, network: b.network, networkName: b.network_name, stationId: b.station_id, stationName: b.station_name, connectorId: b.connector_id,
  connectorLabel: b.connector_label, connectorType: b.connector_type, kw: b.kw, paisePerKwh: b.paise_per_kwh, start: new Date(b.start_at).toISOString(), keptUntil: new Date(b.start_at + KEEP_MS).toISOString(),
});
