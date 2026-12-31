import express, { type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

/** A small pretend charging company with a real OCPI 2.2.1 server, for trying the operator portal and for the tests. */
export function mockOperator(o: { token: string; baseUrl: () => string; speed?: number; now?: () => number; callback?: boolean }) {
  const now = o.now ?? Date.now, speed = o.speed ?? 60, iso = (t = now()) => new Date(t).toISOString();
  const app = express(), charges = new Map<string, { ref: string; evse: string; start: number; end: number | null }>();
  const control = { refuse: false, silent: false, down: false };
  const evse = (uid: string, name: string, kw: number, standard: string, tariff: string, capable = true) => ({
    uid, evse_id: `IN*MCK*E${uid}`, physical_reference: name, last_updated: iso(), capabilities: capable ? ["REMOTE_START_STOP_CAPABLE"] : [],
    status: [...charges.values()].some((c) => c.evse === uid && !c.end) ? "CHARGING" : "AVAILABLE",
    connectors: [{ id: "1", standard, format: "CABLE", power_type: kw > 22 ? "DC" : "AC_3_PHASE", max_voltage: 400, max_amperage: 200, max_electric_power: kw * 1000, tariff_ids: [tariff], last_updated: iso() }],
  });
  const locations = () => [
    { id: "HYD1", publish: true, name: "Mock Operator Hub", address: "Pretend address", city: "Hyderabad", country: "IND", last_updated: iso(), evses: [evse("A1", "Bay A1", 60, "IEC_62196_T2_COMBO", "FLAT"), evse("A2", "Bay A2", 22, "IEC_62196_T2", "FLAT"), evse("A3", "Bay A3", 60, "IEC_62196_T2_COMBO", "TIMED"), evse("A4", "Bay A4", 60, "IEC_62196_T2_COMBO", "FLAT", false)] },
    { id: "HYD2", publish: true, name: "Mock Operator Highway Stop", address: "Pretend address", city: "Suryapet", country: "IND", last_updated: iso(), evses: [evse("B1", "Bay B1", 120, "IEC_62196_T2_COMBO", "FLAT")] },
  ];
  const tariffs = [
    { id: "FLAT", currency: "INR", elements: [{ price_components: [{ type: "ENERGY", price: 18.5, vat: 18, step_size: 1 }] }], last_updated: iso() },
    { id: "TIMED", currency: "INR", elements: [{ price_components: [{ type: "ENERGY", price: 15, step_size: 1 }, { type: "TIME", price: 60, step_size: 60 }] }], last_updated: iso() },
  ];
  const session = (id: string) => {
    const c = charges.get(id)!, kw = locations().flatMap((l) => l.evses).find((e) => e.uid === c.evse)!.connectors[0]!.max_electric_power / 1000;
    const kwh = Math.round(((kw * ((c.end ?? now()) - c.start) * speed) / 3_600_000) * 1000) / 1000;
    return { country_code: "IN", party_id: "MCK", id, start_date_time: iso(c.start), ...(c.end && { end_date_time: iso(c.end) }), kwh, authorization_reference: c.ref, auth_method: "COMMAND", currency: "INR",
      charging_periods: [{ start_date_time: iso(c.start), dimensions: [{ type: "POWER", volume: c.end ? 0 : kw }] }], status: c.end ? "COMPLETED" : "ACTIVE", last_updated: iso() };
  };
  const send = (res: Response, data: unknown) => res.json({ data, status_code: 1000, timestamp: iso() });
  const page = (req: Request, res: Response, all: unknown[]) => {
    const from = Number(req.query.offset) || 0;
    res.set("X-Total-Count", String(all.length));
    send(res, all.slice(from, from + 1)); // One per page, to prove that paging works.
  };
  app.use(express.json());
  app.use((req, res, next) => {
    if (control.down) return void res.status(503).end();
    if (req.headers.authorization !== `Token ${Buffer.from(o.token).toString("base64")}`) return void res.status(401).json({ status_code: 2001, timestamp: iso() });
    next();
  });
  app.get("/ocpi/versions", (_q, res) => { send(res, [{ version: "2.1.1", url: `${o.baseUrl()}/ocpi/2.1.1` }, { version: "2.2.1", url: `${o.baseUrl()}/ocpi/2.2.1` }]); });
  app.get("/ocpi/2.2.1", (_q, res) => { send(res, { version: "2.2.1", endpoints: [...["locations", "tariffs", "sessions", "cdrs"].map((m) => [m, "SENDER"]), ["commands", "RECEIVER"]].map(([m, role]) => ({ identifier: m, role, url: `${o.baseUrl()}/ocpi/2.2.1/${m}` })) }); });
  app.get("/ocpi/2.2.1/locations", (q, res) => page(q, res, locations()));
  app.get("/ocpi/2.2.1/tariffs", (q, res) => page(q, res, tariffs));
  app.get("/ocpi/2.2.1/sessions", (q, res) => page(q, res, [...charges.keys()].map(session)));
  app.post("/ocpi/2.2.1/commands/START_SESSION", (req, res) => {
    const b = req.body;
    if (control.refuse) return void send(res, { result: "REJECTED", timeout: 30 });
    if (!control.silent && ![...charges.values()].some((c) => c.ref === b.authorization_reference)) charges.set(randomUUID(), { ref: b.authorization_reference, evse: b.evse_uid, start: now(), end: null });
    send(res, { result: "ACCEPTED", timeout: 30 });
  });
  app.post("/ocpi/2.2.1/commands/STOP_SESSION", (req, res) => {
    const c = charges.get(req.body.session_id);
    if (c && !c.end) c.end = now();
    send(res, { result: c ? "ACCEPTED" : "UNKNOWN_SESSION", timeout: 30 });
  });
  return { app, charges, control, session };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.MOCK_PORT) || 4000, token = "mock-operator-token";
  mockOperator({ token, baseUrl: () => `http://localhost:${port}` }).app.listen(port, "127.0.0.1", () =>
    console.log(`\nPretend charging company is running. In the operator portal, enter:\n  OCPI address: http://localhost:${port}/ocpi/versions\n  Token: ${token}\n`));
}
