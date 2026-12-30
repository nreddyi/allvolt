import type { DatabaseSync } from "node:sqlite";

export interface Known { ref: string; ocpi_id: string | null; status: string; wh: number; watts: number | null; failure: string | null; updated_at: number }

/** What an operator has told us about charges. An operator can only write about its own. */
export class OcpiStore {
  constructor(private db: DatabaseSync, private now: () => number = Date.now) {}

  get(ref: string): Known | undefined { return this.db.prepare("SELECT * FROM ocpi_sessions WHERE ref = ?").get(ref) as Known | undefined; }

  /** Takes an OCPI session object, sent to us or fetched by us. Returns the charge if it is one of this operator's. */
  session(operatorId: string, s: any): string | null {
    const ref = this.own(operatorId, s?.authorization_reference) ?? (typeof s?.id === "string" ? this.byOcpiId(operatorId, s.id) : null);
    if (!ref) return null;
    const old = this.get(ref), at = Date.parse(s.last_updated) || this.now(), kwh = Number(s.kwh);
    if (old && old.updated_at > at) return ref;
    const ended = old?.status === "COMPLETED";
    this.save(ref, {
      ocpi_id: typeof s.id === "string" ? s.id : old?.ocpi_id ?? null,
      status: ended ? "COMPLETED" : typeof s.status === "string" ? s.status : old?.status ?? "PENDING",
      wh: s.kwh !== undefined && Number.isFinite(kwh) && kwh >= 0 && kwh < 1000 ? Math.round(kwh * 1000) : old?.wh ?? 0,
      watts: power(s) ?? old?.watts ?? null, failure: null, updated_at: at,
    });
    return ref;
  }

  /** The outcome of a start request. */
  commandResult(operatorId: string, ref: string, result: unknown): boolean {
    if (!this.own(operatorId, ref)) return false;
    if (result !== "ACCEPTED" && !this.get(ref)) this.save(ref, { ocpi_id: null, status: "REJECTED", wh: 0, watts: null, failure: String(result).slice(0, 40), updated_at: this.now() });
    return true;
  }

  /** The operator's final record of a charge, kept as sent for checking payments later. */
  record(operatorId: string, r: any): "saved" | "invalid" {
    const wh = Math.round(Number(r?.total_energy) * 1000);
    if (typeof r?.id !== "string" || !r.id || r.id.length > 64 || !Number.isFinite(wh) || wh < 0) return "invalid";
    this.db.prepare("INSERT INTO ocpi_records (operator_id, id, ref, wh, body, received_at) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING")
      .run(operatorId, r.id, this.own(operatorId, r.authorization_reference), wh, JSON.stringify(r), this.now());
    return "saved";
  }

  private own(operatorId: string, ref: unknown): string | null {
    return typeof ref === "string" && this.db.prepare("SELECT 1 FROM sessions WHERE id = ? AND operator_id = ?").get(ref, operatorId) ? ref : null;
  }
  private byOcpiId(operatorId: string, id: string): string | null {
    return (this.db.prepare("SELECT o.ref FROM ocpi_sessions o JOIN sessions s ON s.id = o.ref WHERE o.ocpi_id = ? AND s.operator_id = ?").get(id, operatorId) as { ref: string } | undefined)?.ref ?? null;
  }
  private save(ref: string, k: Omit<Known, "ref">): void {
    this.db.prepare("INSERT OR REPLACE INTO ocpi_sessions (ref, ocpi_id, status, wh, watts, failure, updated_at) VALUES (?,?,?,?,?,?,?)").run(ref, k.ocpi_id, k.status, k.wh, k.watts, k.failure, k.updated_at);
  }
}

function power(s: any): number | null {
  const dims = (s.charging_periods ?? []).at?.(-1)?.dimensions ?? [];
  const p = Array.isArray(dims) ? Number(dims.find((d: any) => d?.type === "POWER")?.volume) : NaN;
  return Number.isFinite(p) && p >= 0 ? Math.round(p * 1000) : null;
}
