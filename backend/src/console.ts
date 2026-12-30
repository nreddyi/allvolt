import express, { type NextFunction, type Request, type Response, Router } from "express";
import { randomUUID } from "node:crypto";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { field, LOGIN_HOURS, type Staff, type StaffAccounts } from "./accounts.ts";
import { together } from "./db.ts";
import type { Registry } from "./ocpi/registry.ts";
import { newToken, sha } from "./security.ts";
import { AppError } from "./types.ts";

export interface ConsoleOptions { db: DatabaseSync; staff: StaffAccounts; registry: Registry; publicUrl: string; secureCookie: boolean; loginLimit: (req: Request, res: Response, next: NextFunction) => void }

const DONE = "state = 'finished'";
/** Our share is taken from the energy price, before GST. */
const COMMISSION = "CAST(ROUND(energy_paise * commission_bp / 10000.0) AS INTEGER)";
const SUMS = `COUNT(*) AS charges, COALESCE(SUM(wh),0) AS wh, COALESCE(SUM(energy_paise),0) AS energy, COALESCE(SUM(gst_paise),0) AS gst, COALESCE(SUM(total_paise),0) AS total, COALESCE(SUM(${COMMISSION}),0) AS commission`;

/** The web console's API: /me for everyone, /operator for charging companies, /admin for Allvolt staff. */
export function consoleApi({ db, staff, registry, publicUrl, secureCookie, loginLimit }: ConsoleOptions): Router {
  const r = Router();
  const all = (sql: string, ...v: SQLInputValue[]) => db.prepare(sql).all(...v) as any[];
  const one = (sql: string, ...v: SQLInputValue[]) => db.prepare(sql).get(...v) as any;
  const me = (res: Response) => res.locals.staff as Staff;
  const cookie = (res: Response, token: string) => res.cookie("allvolt", token, { httpOnly: true, sameSite: "strict", secure: secureCookie, path: "/api/console", maxAge: LOGIN_HOURS * 3_600_000 });

  // Other websites cannot add this header, so they cannot act in a signed-in person's name.
  r.use((req, _res, next) => {
    if (req.method !== "GET" && req.headers["x-allvolt"] !== "1") throw new AppError(403, "blocked", "This request was blocked.");
    next();
  });
  r.use(express.json({ limit: "10kb" }));
  r.post("/register", loginLimit, async (req, res) => { cookie(res, await staff.registerOperator(req.body ?? {})).json({ ok: true }); });
  r.post("/login", loginLimit, async (req, res) => { cookie(res, await staff.signIn(req.body?.email, req.body?.password)).json({ ok: true }); });
  r.post("/logout", (req, res) => { staff.signOut(req.headers.cookie); res.clearCookie("allvolt", { path: "/api/console" }).json({ ok: true }); });

  r.use((req, res, next) => {
    const s = staff.who(req.headers.cookie);
    if (!s) throw new AppError(401, "sign_in", "Sign in to continue.");
    res.locals.staff = s;
    next();
  });
  r.get("/me", (_q, res) => { res.json({ email: me(res).email, role: me(res).role }); });

  /* ---- charging companies: always limited to their own id ---- */
  const op = Router();
  op.use((_q, res, next) => { if (me(res).role !== "operator") throw new AppError(403, "not_allowed", "This page is for charging operators."); next(); });
  op.get("/", (_q, res) => {
    const id = me(res).operatorId!, c = one("SELECT versions_url AS url, result, tested_at AS testedAt FROM connections WHERE operator_id = ?", id);
    res.json({
      ...one("SELECT name, email, phone, status, commission_bp AS commissionBp FROM operators WHERE id = ?", id),
      connection: c ? { url: c.url, testedAt: c.testedAt, result: c.result && JSON.parse(c.result) } : null,
      hasInboundToken: !!one("SELECT 1 FROM inbound_tokens WHERE operator_id = ?", id), ourVersionsUrl: `${publicUrl}/ocpi/versions`,
      totals: one(`SELECT ${SUMS} FROM sessions WHERE operator_id = ? AND ${DONE}`, id),
      active: one("SELECT COUNT(*) AS n FROM sessions WHERE operator_id = ? AND state NOT IN ('finished','failed')", id).n,
    });
  });
  op.put("/connection", (req, res) => {
    const id = me(res).operatorId!, url = field(req.body?.url, "OCPI address", 10, 300), token = field(req.body?.token, "token", 4, 200);
    if (!URL.canParse(url)) throw new AppError(400, "bad_input", "The OCPI address is not valid.");
    if (one("SELECT 1 FROM sessions WHERE operator_id = ? AND state NOT IN ('finished','failed')", id)) throw new AppError(409, "charging", "A charge is running. Change the connection when it has finished.");
    registry.save(id, url, token);
    // A new address has to be checked and approved again before drivers see it.
    db.prepare("UPDATE operators SET status = 'pending' WHERE id = ? AND status = 'sandbox'").run(id);
    staff.log(me(res).id, "Changed the connection", url);
    res.json({ ok: true });
  });
  op.post("/connection/check", loginLimit, async (_q, res) => {
    const c = await registry.check(me(res).operatorId!);
    staff.log(me(res).id, "Checked the connection", c.ok ? "Working" : "Not working", c.message);
    res.json(c);
  });
  op.post("/token", (_q, res) => {
    const token = newToken();
    db.prepare("INSERT INTO inbound_tokens (operator_id, token_hash) VALUES (?,?) ON CONFLICT (operator_id) DO UPDATE SET token_hash = excluded.token_hash").run(me(res).operatorId!, sha(token));
    staff.log(me(res).id, "Made a new token for sending updates");
    res.json({ token });
  });
  op.get("/stations", async (_q, res) => {
    const n = registry.find(`op-${me(res).operatorId}`);
    try { res.json({ stations: n ? await n.stations() : [], problem: null }); }
    catch (e) { res.json({ stations: [], problem: e instanceof Error ? e.message : "Unknown problem" }); }
  });
  op.get("/charges", (_q, res) => { res.json({ charges: charges("s.operator_id = ?", me(res).operatorId!) }); });
  op.get("/settlements", (_q, res) => { res.json({ settlements: settlements("t.operator_id = ?", me(res).operatorId!) }); });
  r.use("/operator", op);

  /* ---- Allvolt staff ---- */
  const ad = Router();
  ad.use((_q, res, next) => { if (me(res).role !== "admin") throw new AppError(403, "not_allowed", "This page is for Allvolt admins."); next(); });
  ad.get("/overview", async (_q, res) => {
    const nets = await Promise.all(registry.visible().map(async (n) => ({ name: n.name, test: n.test, ...(await n.stations().then(
      (s) => { const c = s.flatMap((x) => x.connectors); return { stations: s.length, chargers: c.length, free: c.filter((x) => x.status === "free").length, broken: c.filter((x) => x.status === "broken").length, problem: null }; },
      (e) => ({ stations: 0, chargers: 0, free: 0, broken: 0, problem: e instanceof Error ? e.message : "Unknown problem" }))) })));
    const from = new Date(); from.setHours(0, 0, 0, 0);
    res.json({
      drivers: one("SELECT COUNT(*) AS n FROM users WHERE role = 'driver' AND deleted_at IS NULL").n, devices: one("SELECT COUNT(*) AS n FROM devices").n,
      operators: one("SELECT COUNT(*) AS n FROM operators").n, waiting: one("SELECT COUNT(*) AS n FROM operators WHERE status = 'pending'").n,
      active: one("SELECT COUNT(*) AS n FROM sessions WHERE state NOT IN ('finished','failed')").n, openTickets: one("SELECT COUNT(*) AS n FROM tickets WHERE status = 'open'").n,
      // Test and real figures are never added together.
      test: one(`SELECT ${SUMS} FROM sessions WHERE test = 1 AND ${DONE}`), real: one(`SELECT ${SUMS} FROM sessions WHERE test = 0 AND ${DONE}`),
      failed: one("SELECT COUNT(*) AS n FROM sessions WHERE state = 'failed'").n,
      days: Array.from({ length: 14 }, (_, i) => { const a = new Date(from); a.setDate(a.getDate() - 13 + i); const b = new Date(a); b.setDate(b.getDate() + 1); return { day: a.getTime(), ...one(`SELECT COUNT(*) AS charges, COALESCE(SUM(wh),0) AS wh FROM sessions WHERE ${DONE} AND ended_at >= ? AND ended_at < ?`, a.getTime(), b.getTime()) }; }),
      networks: nets,
    });
  });
  ad.get("/operators", (_q, res) => {
    res.json({ operators: all(`SELECT o.id, o.name, o.email, o.phone, o.status, o.commission_bp AS commissionBp, o.created_at AS createdAt, c.versions_url AS url, c.ok, c.tested_at AS testedAt,
      (SELECT COUNT(*) FROM sessions s WHERE s.operator_id = o.id AND s.${DONE} AND s.settlement_id IS NULL AND s.total_paise > 0) AS unsettled FROM operators o LEFT JOIN connections c ON c.operator_id = o.id ORDER BY o.status = 'pending' DESC, o.name`) });
  });
  ad.put("/operators/:id", (req, res) => {
    const id = String(req.params.id), o = one("SELECT name, status, commission_bp FROM operators WHERE id = ?", id), { status, commissionBp } = req.body ?? {};
    if (!o) throw new AppError(404, "no_operator", "That operator was not found.");
    if (status === "live") throw new AppError(409, "no_payments", "Going live needs a real payment company, which is not connected yet.");
    if (!["sandbox", "suspended"].includes(status)) throw new AppError(400, "bad_input", "Choose a status.");
    if (!Number.isInteger(commissionBp) || commissionBp < 0 || commissionBp > 5000) throw new AppError(400, "bad_input", "Commission must be between 0% and 50%.");
    if (status === "sandbox" && !one("SELECT 1 FROM connections WHERE operator_id = ? AND ok = 1", id)) throw new AppError(409, "not_checked", "The operator's connection must pass its check first.");
    db.prepare("UPDATE operators SET status = ?, commission_bp = ? WHERE id = ?").run(status, commissionBp, id);
    staff.log(me(res).id, "Changed an operator", o.name, `${o.status}, ${o.commission_bp / 100}% to ${status}, ${commissionBp / 100}%`);
    res.json({ ok: true });
  });
  ad.get("/charges", (_q, res) => { res.json({ charges: charges("1 = ?", 1) }); });
  ad.get("/charges/:id", (req, res) => { res.json({ events: all("SELECT at, state, note FROM session_events WHERE session_id = ? ORDER BY id", String(req.params.id)) }); });
  ad.get("/settlements", (_q, res) => { res.json({ settlements: settlements("1 = ?", 1) }); });
  ad.post("/settlements", (req, res) => {
    const id = String(req.body?.operatorId ?? ""), sid = randomUUID();
    const s = together(db, () => {
      const x = one(`SELECT MIN(test) AS lo, MAX(test) AS hi, ${SUMS} FROM sessions WHERE operator_id = ? AND ${DONE} AND settlement_id IS NULL AND total_paise > 0`, id);
      if (!x.charges) throw new AppError(409, "nothing", "There is nothing new to settle for this operator.");
      if (x.lo !== x.hi) throw new AppError(409, "mixed", "Test and real charges cannot be settled together.");
      db.prepare("INSERT INTO settlements (id, operator_id, test, charges, wh, energy_paise, gst_paise, commission_paise, payable_paise, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)")
        .run(sid, id, x.lo, x.charges, x.wh, x.energy, x.gst, x.commission, x.total - x.commission, Date.now());
      db.prepare(`UPDATE sessions SET settlement_id = ? WHERE operator_id = ? AND ${DONE} AND settlement_id IS NULL AND total_paise > 0`).run(sid, id);
      return x;
    });
    staff.log(me(res).id, "Made a settlement", one("SELECT name FROM operators WHERE id = ?", id).name, `${s.charges} charges`);
    res.status(201).json({ id: sid });
  });
  ad.put("/settlements/:id/paid", (req, res) => {
    const reference = field(req.body?.reference, "bank reference", 3, 60);
    if (!db.prepare("UPDATE settlements SET paid_at = ?, reference = ? WHERE id = ? AND paid_at IS NULL").run(Date.now(), reference, String(req.params.id)).changes) throw new AppError(409, "already", "This settlement is already marked as paid.");
    staff.log(me(res).id, "Marked a settlement as paid", String(req.params.id), reference);
    res.json({ ok: true });
  });
  ad.get("/tickets", (_q, res) => {
    res.json({ tickets: all("SELECT t.id, t.message, t.reply, t.status, t.created_at AS createdAt, s.station_name AS station, s.state, s.total_paise AS totalPaise, s.id AS sessionId FROM tickets t LEFT JOIN sessions s ON s.id = t.session_id ORDER BY t.status = 'open' DESC, t.created_at DESC LIMIT 200") });
  });
  ad.put("/tickets/:id", (req, res) => {
    const reply = field(req.body?.reply, "reply", 2, 1000);
    if (!db.prepare("UPDATE tickets SET reply = ?, status = 'closed', closed_at = ? WHERE id = ? AND status = 'open'").run(reply, Date.now(), String(req.params.id)).changes) throw new AppError(409, "closed", "This request is already closed.");
    staff.log(me(res).id, "Answered a support request", String(req.params.id));
    res.json({ ok: true });
  });
  ad.get("/audit", (_q, res) => { res.json({ audit: all("SELECT a.at, u.email, a.action, a.target, a.detail FROM audit a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 200") }); });
  r.use("/admin", ad);
  return r;

  /** mismatch: the operator's final record disagrees with what was billed by more than 10 Wh. */
  function charges(where: string, v: SQLInputValue) {
    return all(`SELECT s.id, s.network_name AS network, s.station_name AS station, s.connector_label AS connector, s.state, s.test, s.wh, s.energy_paise AS energyPaise, s.gst_paise AS gstPaise, s.total_paise AS totalPaise,
      s.failure, s.created_at AS createdAt, s.settlement_id IS NOT NULL AS settled, r.wh AS recordWh, (r.wh IS NOT NULL AND s.state = 'finished' AND ABS(r.wh - s.wh) > 10) AS mismatch
      FROM sessions s LEFT JOIN ocpi_records r ON r.ref = s.id AND r.operator_id = s.operator_id WHERE ${where} GROUP BY s.id ORDER BY s.created_at DESC LIMIT 200`, v);
  }
  function settlements(where: string, v: SQLInputValue) {
    return all(`SELECT t.id, o.name AS operator, t.test, t.charges, t.wh, t.energy_paise AS energyPaise, t.gst_paise AS gstPaise, t.commission_paise AS commissionPaise, t.payable_paise AS payablePaise, t.created_at AS createdAt, t.paid_at AS paidAt, t.reference
      FROM settlements t JOIN operators o ON o.id = t.operator_id WHERE ${where} ORDER BY t.created_at DESC LIMIT 200`, v);
  }
}
