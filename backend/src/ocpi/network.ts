import type { ChargeStation, ChargingNetwork, Reading, StartReply } from "../charging/types.ts";
import type { OcpiClient } from "./client.ts";
import { splitId, toStations } from "./map.ts";
import type { OcpiStore } from "./store.ts";

export interface NetworkOptions { operator: { id: string; name: string; commissionBp: number }; test: boolean; client: OcpiClient; store: OcpiStore; publicUrl: string; now?: () => number; refreshMs?: number }

const WHY: Record<string, string> = {
  EVSE_OCCUPIED: "Someone else is using this charger.", EVSE_INOPERATIVE: "This charger is not working. Try another one.",
  NOT_SUPPORTED: "This charger cannot be started from the app.", TIMEOUT: "The charger did not reply, so nothing was started.",
};

/** A real charging network, reached through the operator's OCPI server. */
export class OcpiNetwork implements ChargingNetwork {
  id: string; name: string; test: boolean; operator;
  appearsWithinMs = 120_000;
  private now: () => number;
  private cached: { at: number; list: Promise<ChargeStation[]> } | null = null;
  private pulled: { at: number; job: Promise<void> } | null = null;

  constructor(private o: NetworkOptions) {
    this.id = `op-${o.operator.id}`;
    this.name = o.operator.name;
    this.test = o.test;
    this.operator = { id: o.operator.id, commissionBp: o.operator.commissionBp };
    this.now = o.now ?? Date.now;
  }

  stations(): Promise<ChargeStation[]> {
    if (!this.cached || this.now() - this.cached.at > (this.o.refreshMs ?? 30_000)) this.cached = { at: this.now(), list: this.load() };
    const mine = this.cached;
    mine.list.catch(() => { if (this.cached === mine) this.cached = null; });
    return mine.list;
  }
  async station(id: string): Promise<ChargeStation | null> { return (await this.stations()).find((s) => s.id === id) ?? null; }

  async start(ref: string, stationId: string, connectorId: string): Promise<StartReply> {
    const [evse, connector] = splitId(connectorId);
    const result = await this.o.client.command("START_SESSION", {
      response_url: `${this.o.publicUrl}/ocpi/2.2.1/commands/START_SESSION/${ref}`,
      token: { country_code: "IN", party_id: "ALV", uid: ref, type: "APP_USER", contract_id: ref, issuer: "Allvolt", valid: true, whitelist: "NEVER", last_updated: new Date(this.now()).toISOString() },
      location_id: stationId, evse_uid: evse, connector_id: connector, authorization_reference: ref,
    });
    this.cached = null;
    return result === "ACCEPTED" ? { accepted: true, confirmed: false } : { accepted: false, reason: "The charging network refused to start. Try another charger." };
  }

  async stop(ref: string): Promise<void> {
    if (!this.o.store.get(ref)?.ocpi_id) await this.pull();
    const s = this.o.store.get(ref);
    if (!s?.ocpi_id || s.status === "COMPLETED") return;
    await this.o.client.command("STOP_SESSION", { response_url: `${this.o.publicUrl}/ocpi/2.2.1/commands/STOP_SESSION/${ref}`, session_id: s.ocpi_id });
  }

  async read(ref: string): Promise<Reading | null> {
    if (this.o.store.get(ref)?.status !== "COMPLETED") await this.pull();
    const s = this.o.store.get(ref);
    if (!s || s.status === "PENDING" || s.status === "RESERVATION") return null;
    if (s.status === "REJECTED" || s.status === "INVALID") return { state: "rejected", reason: WHY[s.failure ?? ""] ?? "The charger could not start. Check the plug, or try another one." };
    return { state: s.status === "COMPLETED" ? "finished" : "charging", wh: s.wh, watts: s.watts ?? 0, battery: null };
  }

  /** Networks should send updates to us. Asking as well means a lost message does not matter. */
  private pull(): Promise<void> {
    if (!this.pulled || this.now() - this.pulled.at > 3000) {
      this.pulled = { at: this.now(), job: this.o.client.list("sessions", { date_from: new Date(this.now() - 86_400_000).toISOString() }).then((l) => { for (const s of l) this.o.store.session(this.operator.id, s); }) };
      this.pulled.job.catch(() => { this.pulled = null; });
    }
    return this.pulled.job;
  }

  private async load(): Promise<ChargeStation[]> {
    const [l, t] = await Promise.all([this.o.client.list("locations"), this.o.client.list("tariffs")]);
    return toStations(l, t).stations;
  }
}
