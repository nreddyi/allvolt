/**
 * What every charging network must provide. It follows the shape of OCPI, the standard most networks use:
 * a start or stop is only a request, and readings and the final amount arrive separately.
 */
export interface ChargingNetwork {
  id: string;
  name: string;
  /** Test networks never deliver electricity, and the app must label them. */
  test: boolean;
  stations(): Promise<ChargeStation[]>;
  station(id: string): Promise<ChargeStation | null>;
  /** ref is our own session id. Sending the same ref twice must not start two charges. */
  start(ref: string, stationId: string, connectorId: string): Promise<StartReply>;
  /** Safe to repeat, also for a ref the network does not know. */
  stop(ref: string): Promise<void>;
  /** How long a charge may take to show up after the network accepts it. */
  appearsWithinMs: number;
  /** Set for a partner network: who gets paid, and our share in hundredths of a percent. */
  operator?: { id: string; commissionBp: number };
  /** null when the network has no charge with this ref, or none yet. */
  read(ref: string): Promise<Reading | null>;
}

export interface ChargeStation { id: string; name: string; address: string; connectors: ChargeConnector[] }
export interface ChargeConnector {
  id: string;
  label: string;
  type: string;
  kw: number;
  status: "free" | "busy" | "broken";
  /** About the car using it now, where the network shares this. Never who it belongs to. */
  inUse?: { battery: number | null; minutesLeft: number | null };
  /** Price per kWh in paise, before GST. */
  paisePerKwh: number;
}
/** confirmed: power is on. Otherwise the network only took the request, and read() tells when it starts. */
export type StartReply = { accepted: true; confirmed: boolean } | { accepted: false; reason: string };
export type Reading = Progress | { state: "rejected"; reason: string };
export interface Progress {
  /** "finished" means the energy figure is final and can be billed. */
  state: "charging" | "finished";
  wh: number;
  watts: number;
  /** Battery level. Most slow AC chargers do not know it. */
  battery: number | null;
}

/** Money goes through this, so a real payment company can replace the test one. Every call must be safe to repeat. */
export interface Payments {
  test: boolean;
  hold(sessionId: string, paise: number): Promise<void>;
  /** Take this much of the hold and release the rest. */
  capture(sessionId: string, paise: number): Promise<void>;
  release(sessionId: string): Promise<void>;
}

/**
 * pending: asked the charger to start      checking: no answer, finding out what happened
 * charging / stopping: power may be on     billing: energy is final, taking payment
 * finished / failed: over
 */
export type SessionState = "pending" | "checking" | "charging" | "stopping" | "billing" | "finished" | "failed";
