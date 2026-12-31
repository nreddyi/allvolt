import type { DatabaseSync } from "node:sqlite";
import type { ChargeConnector, ChargeStation, ChargingNetwork, Payments, Progress, StartReply } from "./types.ts";

type Behaviour = "works" | "in use" | "refuses" | "silent";
interface TestConnector extends Omit<ChargeConnector, "status"> { does: Behaviour }

const CAR_WH = 45_000;
const START_BATTERY = 30;
const c = (id: string, label: string, type: string, kw: number, paisePerKwh: number, does: Behaviour = "works"): TestConnector =>
  ({ id, label, type, kw, paisePerKwh, does });

const STATIONS: { id: string; name: string; address: string; connectors: TestConnector[] }[] = [
  { id: "T1", name: "Test Station One", address: "Not a real place", connectors: [
    c("1", "Fast charger", "CCS2", 60, 1900), c("2", "Slow charger", "Type 2", 7.4, 1200), c("3", "Popular charger", "CCS2", 60, 1900, "in use")] },
  { id: "T2", name: "Test Station Two", address: "Not a real place. For showing problems.", connectors: [
    c("1", "Ultra-fast charger", "CCS2", 120, 2300), c("2", "Charger that refuses", "CCS2", 60, 1900, "refuses"), c("3", "Charger that does not reply", "CCS2", 60, 1900, "silent")] },
];

/** A pretend visitor charges for three minutes in every four, from 52% to 80%. */
const VISIT = 180_000, ROUND = 240_000;

/** A pretend network. It behaves like a real one, including its failures, but no electricity is involved. */
export class TestNetwork implements ChargingNetwork {
  id = "test";
  name = "EV ONE test network";
  test = true;
  appearsWithinMs = 0;

  /** more: made-up stations from the pretend Google Maps, so they can be charged at too. speed: how many pretend seconds pass in each real second. */
  constructor(private db: DatabaseSync, private speed = 60, private now = Date.now, private more: (id: string) => ChargeStation | null = () => null) {}

  async stations(): Promise<ChargeStation[]> {
    return STATIONS.map((s) => ({ ...s, connectors: s.connectors.map(({ does, ...x }) => ({ ...x, ...this.state(s.id, x, does) })) }));
  }

  async station(id: string): Promise<ChargeStation | null> {
    const extra = this.more(id);
    // Our own charge on a charger hides whatever the made-up status says.
    if (extra) return { ...extra, connectors: extra.connectors.map((c) => ({ ...c, ...this.own(id, c) })) };
    return (await this.stations()).find((s) => s.id === id) ?? null;
  }

  async start(ref: string, stationId: string, connectorId: string): Promise<StartReply> {
    if (this.row(ref)) return { accepted: true, confirmed: true };
    const extra = (await this.station(stationId).catch(() => null))?.connectors.find((x) => x.id === connectorId);
    const found = STATIONS.find((s) => s.id === stationId)?.connectors.find((x) => x.id === connectorId) ?? (extra && { ...extra, does: "works" as const });
    if (!found) return { accepted: false, reason: "This charger does not exist." };
    if (found.does === "silent") return new Promise(() => {});
    if (found.does === "refuses") return { accepted: false, reason: "The charger refused to start. Check that the plug is fully in, or try another one." };
    if (extra?.status !== "free") return { accepted: false, reason: "Someone else is using this charger." };
    this.db.prepare("INSERT INTO test_charges (ref, station_id, connector_id, started_at) VALUES (?,?,?,?)").run(ref, stationId, connectorId, this.now());
    return { accepted: true, confirmed: true };
  }

  async stop(ref: string): Promise<void> {
    this.db.prepare("UPDATE test_charges SET stopped_at = ? WHERE ref = ? AND stopped_at IS NULL").run(this.now(), ref);
  }

  async read(ref: string): Promise<Progress | null> {
    const row = this.row(ref);
    if (!row) return null;
    const k = STATIONS.find((s) => s.id === row.station_id)?.connectors.find((x) => x.id === row.connector_id) ?? this.more(row.station_id)?.connectors.find((x) => x.id === row.connector_id);
    if (!k) return null;
    const seconds = Math.max(0, ((row.stopped_at ?? this.now()) - row.started_at) / 1000) * this.speed;
    const room = (CAR_WH * (100 - START_BATTERY)) / 100;
    const wh = Math.min(room, Math.floor((k.kw * 1000 * seconds) / 3600));
    const finished = row.stopped_at !== null || wh >= room;
    // A full car frees the charger.
    if (finished && row.stopped_at === null) await this.stop(ref);
    return {
      state: finished ? "finished" : "charging",
      wh,
      watts: finished ? 0 : k.kw * 1000,
      battery: k.type === "Type 2" ? null : Math.floor(START_BATTERY + (wh / CAR_WH) * 100),
    };
  }

  private own(stationId: string, k: { id: string; type: string; kw: number }): Pick<ChargeConnector, "status" | "inUse"> | null {
    const own = this.db.prepare("SELECT started_at FROM test_charges WHERE station_id = ? AND connector_id = ? AND stopped_at IS NULL").get(stationId, k.id) as { started_at: number } | undefined;
    if (own) {
      const wh = (k.kw * (this.now() - own.started_at) * this.speed) / 3600, battery = Math.min(100, Math.floor(START_BATTERY + (wh / CAR_WH) * 100));
      const left = (CAR_WH * (100 - START_BATTERY)) / 100 - wh;
      return { status: "busy", inUse: k.type === "Type 2" ? { battery: null, minutesLeft: null } : { battery, minutesLeft: Math.max(1, Math.ceil((left / (k.kw * 1000)) * 60)) } };
    }
    return null;
  }

  private state(stationId: string, k: { id: string; type: string; kw: number }, does: Behaviour): Pick<ChargeConnector, "status" | "inUse"> {
    const own = this.own(stationId, k);
    if (own) return own;
    const at = this.now() % ROUND;
    if (does !== "in use" || at >= VISIT) return { status: "free" };
    return { status: "busy", inUse: { battery: Math.floor(52 + (28 * at) / VISIT), minutesLeft: Math.ceil((VISIT - at) / 60_000) } };
  }

  private row(ref: string) {
    return this.db.prepare("SELECT * FROM test_charges WHERE ref = ?").get(ref) as
      { station_id: string; connector_id: string; started_at: number; stopped_at: number | null } | undefined;
  }
}

/** Pretend payments. No bank, card or UPI account is contacted. */
export class TestPayments implements Payments {
  test = true;
  constructor(private db: DatabaseSync) {}

  async hold(id: string, paise: number): Promise<void> {
    this.db.prepare("INSERT INTO test_payments (session_id, held, state) VALUES (?,?,'held') ON CONFLICT DO NOTHING").run(id, paise);
  }
  async capture(id: string, paise: number): Promise<void> {
    const p = this.db.prepare("SELECT held, taken, state FROM test_payments WHERE session_id = ?").get(id) as { held: number; taken: number | null; state: string } | undefined;
    if (p?.state === "captured" && p.taken === paise) return;
    if (p?.state !== "held" || paise > p.held) throw new Error(`Cannot take ${paise} for ${id}`);
    this.db.prepare("UPDATE test_payments SET state = 'captured', taken = ? WHERE session_id = ? AND state = 'held'").run(paise, id);
  }
  async release(id: string): Promise<void> {
    this.db.prepare("UPDATE test_payments SET state = 'released', taken = 0 WHERE session_id = ? AND state = 'held'").run(id);
  }
}
