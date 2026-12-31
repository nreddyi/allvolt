import express, { type NextFunction, type Request, type Response, Router } from "express";
import type { DatabaseSync } from "node:sqlite";
import { sha } from "../security.ts";
import type { OcpiStore } from "./store.ts";

/** Addresses that charging networks call to send us updates (OCPI 2.2.1, as an eMSP). */
export function ocpiReceiver(db: DatabaseSync, store: OcpiStore, publicUrl: string, onSession: (ref: string) => void): Router {
  const r = Router(), base = `${publicUrl}/ocpi/2.2.1`;
  const send = (res: Response, http: number, code: number, extra: object = {}) => res.status(http).json({ status_code: code, timestamp: new Date().toISOString(), ...extra });

  r.use((req: Request, res: Response, next: NextFunction) => {
    const raw = req.headers.authorization?.match(/^Token (\S{1,200})$/)?.[1] ?? "";
    const row = db.prepare("SELECT t.operator_id AS id FROM inbound_tokens t JOIN operators o ON o.id = t.operator_id WHERE t.token_hash = ? AND o.status != 'pending'")
      .get(sha(Buffer.from(raw, "base64").toString("utf8"))) as { id: string } | undefined;
    if (!row) return void send(res, 401, 2001, { status_message: "Unknown token" });
    res.locals.operator = row.id;
    next();
  });
  r.use(express.json({ limit: "1mb" }));

  r.get("/versions", (_q, res) => { send(res, 200, 1000, { data: [{ version: "2.2.1", url: base }] }); });
  r.get("/2.2.1", (_q, res) => {
    send(res, 200, 1000, { data: { version: "2.2.1", endpoints: ["sessions", "cdrs"].map((m) => ({ identifier: m, role: "RECEIVER", url: `${base}/${m}` })) } });
  });

  const session = (req: Request, res: Response) => {
    const ref = store.session(res.locals.operator, { ...req.body, id: String(req.params.id) });
    if (!ref) return void send(res, 200, 2003, { status_message: "Unknown session" });
    onSession(ref);
    send(res, 200, 1000);
  };
  r.put("/2.2.1/sessions/:cc/:party/:id", session);
  r.patch("/2.2.1/sessions/:cc/:party/:id", session);
  r.post("/2.2.1/cdrs", (req, res) => {
    if (store.record(res.locals.operator, req.body) === "invalid") return void send(res, 200, 2001, { status_message: "Invalid record" });
    res.set("Location", `${base}/cdrs/${encodeURIComponent(req.body.id)}`);
    send(res, 200, 1000);
  });
  r.post("/2.2.1/commands/:command/:ref", (req, res) => {
    const ok = req.params.command !== "START_SESSION" || store.commandResult(res.locals.operator, String(req.params.ref), req.body?.result);
    send(res, 200, ok ? 1000 : 2003);
    if (ok) onSession(String(req.params.ref));
  });
  r.use((_q, res) => { send(res, 404, 2000, { status_message: "Unknown address" }); });
  return r;
}
