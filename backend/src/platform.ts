import type { DatabaseSync } from "node:sqlite";
import { type CodeSender, Drivers, StaffAccounts } from "./accounts.ts";
import { Bookings } from "./charging/bookings.ts";
import { Sessions } from "./charging/sessions.ts";
import type { ChargingNetwork, Payments } from "./charging/types.ts";
import { Registry } from "./ocpi/registry.ts";
import type { Fetcher } from "./ocpi/safeFetch.ts";
import { OcpiStore } from "./ocpi/store.ts";
import type { Secrets } from "./security.ts";
import { Support } from "./support.ts";

export interface PlatformOptions {
  db: DatabaseSync; secrets: Secrets; payments: Payments; testNetwork: ChargingNetwork | null; fetcher: Fetcher;
  /** The address the outside world uses to reach this server. */
  publicUrl: string; sender: CodeSender | null; now?: () => number; replyMs?: number; giveUpMs?: number;
}

/** Everything behind the charging, account and console addresses, put together once for the server and the tests. */
export function buildPlatform(o: PlatformOptions) {
  const store = new OcpiStore(o.db, o.now), registry = new Registry({ ...o, store });
  const sessions: Sessions = new Sessions({ bookings: () => bookings, db: o.db, payments: o.payments, networks: () => registry.visible(), network: (id) => registry.find(id), now: o.now, replyMs: o.replyMs, giveUpMs: o.giveUpMs });
  const bookings: Bookings = new Bookings(o.db, (n, s, c) => sessions.find(n, s, c), o.now);
  return { bookings, db: o.db, publicUrl: o.publicUrl, store, registry, sessions, drivers: new Drivers(o.db, o.secrets, o.sender, o.now), staff: new StaffAccounts(o.db, o.now), support: new Support(o.db, o.now) };
}
export type Platform = ReturnType<typeof buildPlatform>;
