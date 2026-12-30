import type { DatabaseSync } from "node:sqlite";
import type { ChargingNetwork } from "../charging/types.ts";
import type { Secrets } from "../security.ts";
import { AppError } from "../types.ts";
import { OcpiClient } from "./client.ts";
import { toStations } from "./map.ts";
import { OcpiNetwork } from "./network.ts";
import { type Fetcher, RemoteError } from "./safeFetch.ts";
import type { OcpiStore } from "./store.ts";

interface Row { id: string; name: string; status: string; commission_bp: number; versions_url: string | null; token_box: string | null }
export interface Check { ok: boolean; message: string; stations: number; chargers: number; leftOut: { price: number; start: number } }

/** Every charging network the server knows: the pretend one, and each operator with a connection. */
export class Registry {
  private live = new Map<string, { key: string; network: OcpiNetwork }>();
  constructor(private o: { db: DatabaseSync; secrets: Secrets; store: OcpiStore; fetcher: Fetcher; publicUrl: string; testNetwork: ChargingNetwork | null; now?: () => number }) {}

  /** Drivers see approved operators. Ones still being tested appear only where the test network does. */
  visible(): ChargingNetwork[] {
    const rows = this.rows("o.status = 'live' OR (o.status = 'sandbox' AND ?)", this.o.testNetwork ? 1 : 0);
    return [...(this.o.testNetwork ? [this.o.testNetwork] : []), ...rows.flatMap((r) => this.build(r) ?? [])];
  }
  find(id: string): ChargingNetwork | undefined {
    if (this.o.testNetwork?.id === id) return this.o.testNetwork;
    const row = id.startsWith("op-") ? this.rows("o.id = ?", id.slice(3))[0] : undefined;
    return row && (this.build(row) ?? undefined);
  }

  save(operatorId: string, url: string, token: string): void {
    this.o.db.prepare("INSERT INTO connections (operator_id, versions_url, token_box) VALUES (?,?,?) ON CONFLICT (operator_id) DO UPDATE SET versions_url = excluded.versions_url, token_box = excluded.token_box, result = NULL, ok = NULL, tested_at = NULL")
      .run(operatorId, url, this.o.secrets.seal(token, operatorId));
  }

  /** Tries the whole connection and says in plain words what works. */
  async check(operatorId: string): Promise<Check> {
    const row = this.rows("o.id = ?", operatorId)[0];
    if (!row?.versions_url) throw new AppError(400, "no_connection", "Save your OCPI address and token first.");
    let r: Check;
    try {
      const c = this.client(row), [locations, tariffs] = [await c.list("locations"), await c.list("tariffs")];
      await c.list("sessions", { date_from: new Date(Date.now() - 3_600_000).toISOString() });
      await c.endpoint("commands", "RECEIVER");
      const { stations, left } = toStations(locations, tariffs), chargers = stations.reduce((n, s) => n + s.connectors.length, 0);
      r = { ok: chargers > 0, message: chargers ? "Everything needed is working." : "Connected, but no charger can be used yet. See what was left out.", stations: stations.length, chargers, leftOut: left };
    } catch (e) {
      if (!(e instanceof RemoteError)) console.error("Connection check:", e);
      r = { ok: false, message: e instanceof RemoteError ? e.message : "The server sent something unexpected.", stations: 0, chargers: 0, leftOut: { price: 0, start: 0 } };
    }
    this.o.db.prepare("UPDATE connections SET result = ?, ok = ?, tested_at = ? WHERE operator_id = ?").run(JSON.stringify(r), r.ok ? 1 : 0, Date.now(), operatorId);
    return r;
  }

  private rows(where: string, value: string | number): Row[] {
    return this.o.db.prepare(`SELECT o.id, o.name, o.status, o.commission_bp, c.versions_url, c.token_box FROM operators o LEFT JOIN connections c ON c.operator_id = o.id WHERE ${where} ORDER BY o.name`).all(value) as unknown as Row[];
  }
  private client(r: Row): OcpiClient { return new OcpiClient(r.versions_url!, this.o.secrets.open(r.token_box!, r.id), this.o.fetcher); }
  private build(r: Row): OcpiNetwork | null {
    if (!r.versions_url || !r.token_box) return null;
    const key = JSON.stringify(r), old = this.live.get(r.id);
    if (old?.key === key) return old.network;
    const network = new OcpiNetwork({ operator: { id: r.id, name: r.name, commissionBp: r.commission_bp }, test: r.status !== "live", client: this.client(r), store: this.o.store, publicUrl: this.o.publicUrl, now: this.o.now });
    this.live.set(r.id, { key, network });
    return network;
  }
}
