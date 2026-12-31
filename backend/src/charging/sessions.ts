import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { together } from "../db.ts";
import { AppError } from "../types.ts";
import type { Bookings } from "./bookings.ts";
import { bill, GST_PERCENT, whFor } from "./money.ts";
import type { ChargingNetwork, Payments, Reading, SessionState } from "./types.ts";

export const MIN_HOLD = 5_000; // ₹50
export const MAX_HOLD = 200_000; // ₹2,000

interface Row {
  id: string; owner_id: string; request_id: string; state: SessionState;
  network: string; network_name: string; test: number;
  station_id: string; station_name: string; connector_id: string; connector_label: string; connector_type: string; kw: number;
  paise_per_kwh: number; hold_paise: number; wh: number; watts: number; battery: number | null;
  energy_paise: number | null; gst_paise: number | null; total_paise: number | null;
  end_reason: string | null; failure: string | null;
  created_at: number; started_at: number | null; reading_at: number | null; ended_at: number | null;
}
export interface StartRequest { requestId: string; network: string; stationId: string; connectorId: string; holdPaise: number }
export interface Options {
  db: DatabaseSync; payments: Payments;
  /** Networks drivers can start on now. */
  networks(): ChargingNetwork[];
  /** Any network, including one switched off while a charge is still running on it. */
  network(id: string): ChargingNetwork | undefined;
  /** Keeps booked chargers for the driver who booked them. */
  bookings?: () => Pick<Bookings, "check" | "used">;
  now?: () => number;
  /** How long to wait for a network to answer, and how long to keep asking when it does not. */
  replyMs?: number; giveUpMs?: number;
}

/**
 * Owns every charge from start to bill. The phone only asks and watches: if the app closes, the charge carries on here,
 * and if this server restarts, tick() picks up every open charge from the database.
 */
export class Sessions {
  private busy = new Set<string>();
  private now: () => number;

  constructor(private o: Options) {
    this.now = o.now ?? Date.now;
  }

  get networks(): ChargingNetwork[] { return this.o.networks(); }

  async start(ownerId: string, q: StartRequest, signedIn = false) {
    const repeat = this.o.db.prepare("SELECT * FROM sessions WHERE owner_id = ? AND request_id = ?").get(ownerId, q.requestId) as Row | undefined;
    if (repeat) return view(repeat);

    const { network, station, connector } = await this.find(q.network, q.stationId, q.connectorId);
    checkHold(q.holdPaise);
    // Pretend money must never pay for real electricity, or the other way round.
    if (network.test !== this.o.payments.test) throw new AppError(503, "no_payments", "Paying for this network is not set up yet, so it cannot be used.");
    if (!network.test && !signedIn) throw new AppError(401, "sign_in", "Sign in with your phone number to charge here.");
    if (connector.status !== "free") throw new AppError(409, "connector_busy", "This charger is not free any more. Nothing was held. Choose another one.");
    this.o.bookings?.().check(ownerId, network.id, station.id, connector.id);

    const id = randomUUID();
    try {
      this.o.db.prepare(`INSERT INTO sessions (id, owner_id, request_id, state, network, network_name, test, station_id, station_name,
        connector_id, connector_label, connector_type, kw, paise_per_kwh, hold_paise, created_at, operator_id, commission_bp)
        VALUES (?,?,?,'pending',?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .run(id, ownerId, q.requestId, network.id, network.name, network.test ? 1 : 0, station.id, station.name,
          connector.id, connector.label, connector.type, connector.kw, connector.paisePerKwh, q.holdPaise, this.now(), network.operator?.id ?? null, network.operator?.commissionBp ?? 0);
    } catch (e) {
      if (!String(e).includes("UNIQUE")) throw e;
      const same = this.o.db.prepare("SELECT * FROM sessions WHERE owner_id = ? AND request_id = ?").get(ownerId, q.requestId) as Row | undefined;
      if (same) return view(same);
      if (this.active(ownerId)) throw new AppError(409, "already_charging", "You already have a charge running. Finish it before starting another.");
      throw new AppError(409, "connector_busy", "Someone else just started on this charger. Nothing was held.");
    }
    this.log(id, "pending", "Start requested");
    this.o.bookings?.().used(ownerId, network.id, station.id, connector.id);
    void this.guard(id, () => this.begin(id, network));
    return view(this.row(id));
  }

  /** Asking twice is fine. */
  stop(ownerId: string, id: string) {
    const s = this.owned(ownerId, id);
    if (s.state === "charging") {
      this.move(id, "stopping", "Driver pressed stop", { end_reason: "driver" });
      void this.advance(id);
    } else if (s.state === "pending" || s.state === "checking") {
      throw new AppError(409, "not_started", "The charger is still answering. Wait a few seconds, then try again.");
    }
    return view(this.row(id));
  }

  get(ownerId: string, id: string) { return view(this.owned(ownerId, id)); }

  active(ownerId: string) {
    const r = this.o.db.prepare("SELECT * FROM sessions WHERE owner_id = ? AND state NOT IN ('finished','failed')").get(ownerId) as Row | undefined;
    return r ? view(r) : null;
  }

  history(ownerId: string) {
    return (this.o.db.prepare("SELECT * FROM sessions WHERE owner_id = ? AND state IN ('finished','failed') ORDER BY created_at DESC, rowid DESC LIMIT 50")
      .all(ownerId) as unknown as Row[]).map(view);
  }

  async quote(networkId: string, stationId: string, connectorId: string, holdPaise: number) {
    const { connector } = await this.find(networkId, stationId, connectorId);
    checkHold(holdPaise);
    const wh = whFor(holdPaise, connector.paisePerKwh);
    return { holdPaise, maxWh: wh, minutes: Math.round((wh / (connector.kw * 1000)) * 60), paisePerKwh: connector.paisePerKwh, gstPercent: GST_PERCENT, ...bill(wh, connector.paisePerKwh, holdPaise) };
  }

  /** A network sent news about this charge. */
  nudge(id: string): void {
    const s = this.o.db.prepare("SELECT * FROM sessions WHERE id = ?").get(id) as Row | undefined;
    if (!s) return;
    if (s.state !== "failed") return void this.advance(id);
    // We told the driver it did not start, and then it did. Switch it off; they are not billed.
    const network = this.o.network(s.network);
    if (network) void this.guard(id, async () => { if ((await network.read(id))?.state === "charging") await network.stop(id); });
  }

  /** Move every open charge forward. Called once a second by the server. */
  async tick(): Promise<void> {
    const open = this.o.db.prepare("SELECT id FROM sessions WHERE state NOT IN ('finished','failed')").all() as { id: string }[];
    await Promise.all(open.map((s) => this.advance(s.id)));
  }

  private async begin(id: string, network: ChargingNetwork): Promise<void> {
    const s = this.row(id);
    try {
      await this.o.payments.hold(id, s.hold_paise);
    } catch (e) {
      console.error(`Hold failed for ${id}:`, e);
      return this.fail(id, "The payment could not be held, so the charge was not started.");
    }
    try {
      const reply = await this.reply(network.start(id, s.station_id, s.connector_id));
      if (!reply.accepted) return await this.fail(id, reply.reason);
      if (reply.confirmed) this.move(id, "charging", "Charger started", { started_at: this.now() });
      else this.move(id, "checking", "Network accepted the request");
    } catch {
      // No answer does not mean "not started". Find out before telling the driver anything.
      this.move(id, "checking", "No answer to the start request");
    }
  }

  private advance(id: string): Promise<void> {
    return this.guard(id, async () => {
      const s = this.row(id);
      const network = this.o.network(s.network);
      if (!network) return;
      if (s.state === "billing") return this.settle(s);
      // A pending charge nobody is working on means the server stopped halfway through starting it.
      if (s.state === "pending") return this.move(id, "checking", "Server restarted while starting");

      if (s.state === "stopping") await this.reply(network.stop(id)).catch(() => {});
      let r: Reading | null;
      try {
        r = await this.reply(network.read(id));
      } catch {
        if (s.state === "checking" && this.now() - s.created_at > (this.o.giveUpMs ?? 180_000)) await this.abandon(id, network);
        return;
      }
      if (s.state === "checking") {
        if (!r) return this.now() - s.created_at >= network.appearsWithinMs ? this.abandon(id, network) : undefined;
        if (r.state === "rejected") return this.fail(id, r.reason);
        this.move(id, "charging", "Charger started", { started_at: this.now() });
      }
      if (!r || r.state === "rejected") return;

      // A meter only goes up. Ignore a lower figure.
      const wh = Math.max(s.wh, Math.round(r.wh));
      this.set(id, { wh, watts: Math.round(r.watts), battery: r.battery, reading_at: this.now() });
      if (r.state === "finished") return this.finish(id, wh);
      if (s.state !== "stopping" && wh >= whFor(s.hold_paise, s.paise_per_kwh)) {
        this.move(id, "stopping", "Spending limit reached", { end_reason: "limit" });
        await this.reply(network.stop(id)).catch(() => {});
      }
    });
  }

  private async finish(id: string, wh: number): Promise<void> {
    const s = this.row(id), b = bill(wh, s.paise_per_kwh, s.hold_paise);
    this.move(id, "billing", `Final energy ${wh} Wh`, {
      watts: 0, energy_paise: b.energyPaise, gst_paise: b.gstPaise, total_paise: b.totalPaise, ended_at: this.now(), end_reason: s.end_reason ?? "charger",
    });
    await this.settle(this.row(id));
  }

  /** Repeated until it works. The amount was fixed in finish(), so a retry can never charge a different sum. */
  private async settle(s: Row): Promise<void> {
    try {
      if (s.total_paise) await this.o.payments.capture(s.id, s.total_paise);
      else await this.o.payments.release(s.id);
      this.move(s.id, "finished", `Paid ${s.total_paise} paise`);
    } catch (e) {
      console.error(`Payment for ${s.id} will be retried:`, e);
    }
  }

  /** The charge never began. Also tell the network to stop, in case it starts late. */
  private async abandon(id: string, network: ChargingNetwork): Promise<void> {
    await this.reply(network.stop(id)).catch(() => {});
    await this.fail(id, "The charger did not reply, so nothing was started.");
  }

  private async fail(id: string, reason: string): Promise<void> {
    await this.o.payments.release(id);
    this.move(id, "failed", reason, { failure: reason, ended_at: this.now(), total_paise: 0 });
  }

  /** One station with its chargers as they are now. */
  async station(networkId: string, stationId: string) {
    const network = this.o.networks().find((n) => n.id === networkId);
    const station = network && (await this.reply(network.station(stationId)).catch(() => {
      throw new AppError(502, "network_down", "The charging network did not answer. Try again in a moment.");
    }));
    if (!network || !station) throw new AppError(404, "no_station", "This station is not available right now.");
    return { network: { id: network.id, name: network.name, test: network.test, pretend: network.id === "test" }, station };
  }

  async find(networkId: string, stationId: string, connectorId: string) {
    const network = this.o.networks().find((n) => n.id === networkId);
    const station = network && (await this.reply(network.station(stationId)).catch(() => {
      throw new AppError(502, "network_down", "The charging network did not answer. Try again in a moment.");
    }));
    const connector = station?.connectors.find((x) => x.id === connectorId);
    if (!network || !station || !connector) throw new AppError(404, "no_connector", "That charger was not found.");
    return { network, station, connector };
  }

  /** Only one job at a time may change a session. */
  private async guard(id: string, job: () => Promise<void> | void): Promise<void> {
    if (this.busy.has(id)) return;
    this.busy.add(id);
    try {
      await job();
    } catch (e) {
      console.error(`Session ${id}:`, e);
    } finally {
      this.busy.delete(id);
    }
  }

  private async reply<T>(p: Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([p, new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("no reply")), this.o.replyMs ?? 8000); })]);
    } finally {
      clearTimeout(timer);
    }
  }

  private row(id: string): Row { return this.o.db.prepare("SELECT * FROM sessions WHERE id = ?").get(id) as unknown as Row; }

  private owned(ownerId: string, id: string): Row {
    const r = this.o.db.prepare("SELECT * FROM sessions WHERE id = ? AND owner_id = ?").get(id, ownerId) as Row | undefined;
    if (!r) throw new AppError(404, "no_session", "That charge was not found.");
    return r;
  }

  private set(id: string, v: Partial<Row>): void {
    const keys = Object.keys(v) as (keyof Row)[];
    this.o.db.prepare(`UPDATE sessions SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).run(...keys.map((k) => v[k] ?? null), id);
  }
  private move(id: string, state: SessionState, note: string, more: Partial<Row> = {}): void {
    together(this.o.db, () => {
      this.set(id, { ...more, state });
      this.log(id, state, note);
    });
  }
  private log(id: string, state: SessionState, note: string): void {
    this.o.db.prepare("INSERT INTO session_events (session_id, at, state, note) VALUES (?,?,?,?)").run(id, this.now(), state, note);
  }
}

function checkHold(paise: number): void {
  if (!Number.isSafeInteger(paise) || paise < MIN_HOLD || paise > MAX_HOLD) throw new AppError(400, "bad_amount", "Choose an amount between ₹50 and ₹2,000.");
}

const iso = (t: number | null) => (t === null ? null : new Date(t).toISOString());

/** What the app is allowed to see. */
function view(s: Row) {
  const final = s.total_paise !== null;
  const b = final
    ? { energyPaise: s.energy_paise ?? 0, gstPaise: s.gst_paise ?? 0, totalPaise: s.total_paise! }
    : bill(s.wh, s.paise_per_kwh, s.hold_paise);
  return {
    id: s.id, state: s.state, test: s.test === 1, network: s.network, networkName: s.network_name,
    stationId: s.station_id, stationName: s.station_name, connectorLabel: s.connector_label, connectorType: s.connector_type, kw: s.kw,
    paisePerKwh: s.paise_per_kwh, gstPercent: GST_PERCENT, holdPaise: s.hold_paise,
    wh: s.wh, watts: s.watts, battery: s.battery, ...b, billIsFinal: final,
    endReason: s.end_reason, failure: s.failure,
    createdAt: iso(s.created_at)!, startedAt: iso(s.started_at), readingAt: iso(s.reading_at), endedAt: iso(s.ended_at),
  };
}
export type SessionView = ReturnType<typeof view>;
