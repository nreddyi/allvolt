import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { StaffAccounts } from "../src/accounts.ts";
import { createApp } from "../src/app.ts";
import { DailyBudget } from "../src/budget.ts";
import { TestNetwork, TestPayments } from "../src/charging/testNetwork.ts";
import { openDb } from "../src/db.ts";
import { mockOperator } from "../src/mockOperator.ts";
import { simplePrice } from "../src/ocpi/map.ts";
import { isPublic, makeFetcher } from "../src/ocpi/safeFetch.ts";
import { buildPlatform } from "../src/platform.ts";
import { Secrets } from "../src/security.ts";
import { SavedListSource } from "../src/sources/savedList.ts";

const open: Server[] = [];
after(() => open.forEach((s) => { s.closeAllConnections(); s.close(); }));
const listen = (h: RequestListener) => new Promise<string>((r) => { const s = createServer(h); open.push(s); s.listen(0, "127.0.0.1", () => r(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)); });
const until = async (ok: () => boolean | Promise<boolean>, step?: () => unknown) => { for (let i = 0; i < 200; i++) { if (await ok()) return; await step?.(); await new Promise((r) => setTimeout(r, 5)); } assert.fail("waited too long"); };
const PW = "a long password";

async function world() {
  const db = openDb(":memory:"), clock = { t: Date.now() }, now = () => clock.t, codes: string[] = [];
  let base = "";
  const p = buildPlatform({ db, secrets: new Secrets("s".repeat(40)), payments: new TestPayments(db), testNetwork: new TestNetwork(db, 1, now), fetcher: makeFetcher({ allowThisComputer: true, timeoutMs: 2000 }),
    publicUrl: "http://placeholder", sender: { where: "terminal", async send(_p, c) { codes.push(c); } }, now, replyMs: 1500, giveUpMs: 1000 });
  base = await listen((q, s) => app(q, s));
  const app = createApp({ sources: [new SavedListSource("data")], budget: new DailyBudget(1, "/nonexistent/x"), platform: p, consoleDir: "web", perMinute: 1000, sensitivePerMinute: 1000 });
  const raw = async (path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) => {
    const r = await fetch(base + path, { method, headers: { ...(body !== undefined && { "Content-Type": "application/json" }), ...headers }, ...(body !== undefined && { body: JSON.stringify(body) }) });
    const text = await r.text();
    return { status: r.status, text, body: text.startsWith("{") ? JSON.parse(text) : null, cookie: r.headers.get("set-cookie") ?? "" };
  };
  const person = (cookie: string) => (path: string, method = "GET", body?: unknown) => raw(`/api/console${path}`, method, body, { Cookie: cookie.split(";")[0]!, "X-Allvolt": "1" });
  const enter = async (path: string, body: object) => { const r = await raw(`/api/console${path}`, "POST", body, { "X-Allvolt": "1" }); return { ...r, as: person(r.cookie) }; };
  const driver = async () => { const { token } = (await raw("/api/devices", "POST")).body; return (path: string, method = "GET", body?: unknown) => raw(`/api${path}`, method, body, { Authorization: `Bearer ${token}` }); };
  const register = (email: string) => enter("/register", { company: `Company ${email}`, phone: "9876543210", email, password: PW });
  const admin = async () => { await new StaffAccounts(db).setAdmin("admin@example.com", PW); return (await enter("/login", { email: "admin@example.com", password: PW })).as; };
  return { db, clock, now, p, raw, enter, driver, register, admin, codes };
}

/** An operator that is connected and approved, with its pretend charging company. */
async function connected() {
  const w = await world();
  let url = "";
  const mock = mockOperator({ token: "tok-en", baseUrl: () => url, speed: 1, now: w.now });
  url = await listen(mock.app);
  const op = (await w.register("op@example.com")).as, admin = await w.admin();
  assert.equal((await op("/operator/connection", "PUT", { url: `${url}/ocpi/versions`, token: "tok-en" })).status, 200);
  const check = (await op("/operator/connection/check", "POST")).body;
  const id = (await admin("/admin/operators")).body.operators[0].id as string;
  assert.equal((await admin(`/admin/operators/${id}`, "PUT", { status: "sandbox", commissionBp: 1000 })).status, 200);
  const inbound = (await op("/operator/token", "POST")).body.token as string;
  const push = (path: string, method: string, body: unknown, token = inbound) => w.raw(`/ocpi/2.2.1${path}`, method, body, { Authorization: `Token ${Buffer.from(token).toString("base64")}` });
  const ask = (x = {}) => ({ requestId: randomUUID(), network: `op-${id}`, stationId: "HYD1", connectorId: "A1~1", holdPaise: 50_000, ...x });
  return { ...w, mock, op, admin, id, check, push, ask };
}

test("a charge on a partner network over OCPI, from connection check to settlement", async () => {
  const w = await connected(), d = await w.driver();
  assert.deepEqual(w.check, { ok: true, message: "Everything needed is working.", stations: 2, chargers: 3, leftOut: { price: 1, start: 1 } });
  const nets = (await d("/charging/networks")).body.networks;
  assert.deepEqual(nets.map((n: any) => [n.test, n.pretend, n.available]), [[true, true, true], [true, false, true]]);
  assert.deepEqual(nets[1].stations[0].connectors[0], { id: "A1~1", label: "Bay A1", type: "CCS2", kw: 60, status: "free", paisePerKwh: 1850 });

  const s = (await d("/sessions", "POST", w.ask())).body, get = async () => (await d(`/sessions/${s.id}`)).body;
  await until(async () => (await get()).state === "charging", () => { w.clock.t += 4000; return w.p.sessions.tick(); });
  const begun = [...w.mock.charges.values()][0]!;
  w.clock.t = begun.start + 600_000;
  await w.p.sessions.tick();
  assert.equal((await get()).wh, 10_000);
  assert.equal((await get()).watts, 60_000);
  await d(`/sessions/${s.id}/stop`, "POST");
  await until(async () => (await get()).state === "finished", () => { w.clock.t += 4000; return w.p.sessions.tick(); });
  const end = await get(), wh = Math.round(w.mock.session([...w.mock.charges.keys()][0]!).kwh * 1000);
  assert.equal(end.wh, wh);
  assert.equal(end.energyPaise, Math.round(wh * 1.85));

  // The operator's final record is stored once. A different energy figure is flagged, and does not change the bill.
  const cdr = { id: "CDR1", total_energy: wh / 1000 + 1, authorization_reference: s.id };
  assert.equal((await w.push("/cdrs", "POST", cdr)).body.status_code, 1000);
  await w.push("/cdrs", "POST", cdr);
  const list = (await w.op("/operator/charges")).body.charges;
  assert.deepEqual([list.length, list[0].mismatch, list[0].totalPaise], [1, 1, end.totalPaise]);

  assert.equal((await w.admin("/admin/settlements", "POST", { operatorId: w.id })).status, 201);
  assert.equal((await w.admin("/admin/settlements", "POST", { operatorId: w.id })).body.error, "nothing");
  const [t] = (await w.op("/operator/settlements")).body.settlements;
  assert.equal(t.commissionPaise, Math.round(end.energyPaise * 0.1));
  assert.equal(t.payablePaise + t.commissionPaise, end.totalPaise);
  assert.equal((await w.admin(`/admin/settlements/${t.id}/paid`, "PUT", { reference: "UTR123" })).status, 200);
  assert.equal((await w.admin(`/admin/settlements/${t.id}/paid`, "PUT", { reference: "UTR999" })).status, 409);
  const o = (await w.admin("/admin/overview")).body;
  assert.deepEqual([o.test.charges, o.real.charges, o.test.total], [1, 0, end.totalPaise]);
});

test("partner problems: refused, accepted but never started, reported failure, offline", async () => {
  const w = await connected(), d = await w.driver();
  const run = async (ok: string, x = {}) => { const s = (await d("/sessions", "POST", w.ask(x))).body; await until(async () => (await d(`/sessions/${s.id}`)).body.state === ok, () => { w.clock.t += 4000; return w.p.sessions.tick(); }); return (await d(`/sessions/${s.id}`)).body; };
  w.mock.control.refuse = true;
  assert.match((await run("failed")).failure, /refused/);
  w.mock.control.refuse = false; w.mock.control.silent = true;
  const t0 = w.clock.t, none = await run("failed");
  assert.match(none.failure, /did not reply/);
  assert.ok(w.clock.t - t0 >= 100_000, "waits before giving up");

  const s = (await d("/sessions", "POST", w.ask())).body;
  await until(async () => (await d(`/sessions/${s.id}`)).body.state === "checking");
  await w.push(`/commands/START_SESSION/${s.id}`, "POST", { result: "EVSE_OCCUPIED" });
  await until(async () => (await d(`/sessions/${s.id}`)).body.state === "failed", () => w.p.sessions.tick());
  assert.match((await d(`/sessions/${s.id}`)).body.failure, /Someone else/);

  w.mock.control.down = true;
  w.clock.t += 60_000;
  const nets = (await d("/charging/networks")).body.networks;
  assert.deepEqual(nets.map((n: any) => n.available), [true, false]);
  assert.equal((await d("/sessions", "POST", w.ask())).body.error, "network_down");
});

test("a charge that starts after the driver was told it failed is switched off and not billed", async () => {
  const w = await connected(), d = await w.driver();
  w.mock.control.silent = true;
  const s = (await d("/sessions", "POST", w.ask())).body;
  await until(async () => (await d(`/sessions/${s.id}`)).body.state === "failed", () => { w.clock.t += 5000; return w.p.sessions.tick(); });
  w.mock.charges.set("late", { ref: s.id, evse: "A1", start: w.clock.t, end: null });
  await w.push("/sessions/IN/MCK/late", "PUT", w.mock.session("late"));
  await until(() => w.mock.charges.get("late")!.end !== null);
  assert.equal((await d(`/sessions/${s.id}`)).body.totalPaise, 0);
});

test("one operator cannot see or change another operator's charges", async () => {
  const w = await connected(), d = await w.driver(), rival = (await w.register("rival@example.com")).as;
  const s = (await d("/sessions", "POST", w.ask())).body;
  await until(async () => (await d(`/sessions/${s.id}`)).body.state === "charging", () => { w.clock.t += 4000; return w.p.sessions.tick(); });
  const token = (await rival("/operator/token", "POST")).body.token;
  const fake = { id: "x", authorization_reference: s.id, kwh: 900, status: "COMPLETED", last_updated: "2099-01-01T00:00:00Z" };
  assert.equal((await w.push("/sessions/IN/RIV/x", "PUT", fake, token)).status, 401, "not approved yet");
  w.db.prepare("UPDATE operators SET status = 'sandbox' WHERE email = 'rival@example.com'").run();
  assert.equal((await w.push("/sessions/IN/RIV/x", "PUT", fake, token)).body.status_code, 2003);
  assert.equal((await w.push("/sessions/IN/RIV/x", "PUT", fake, "guess")).status, 401);
  assert.equal((await d(`/sessions/${s.id}`)).body.state, "charging");
  assert.deepEqual((await rival("/operator/charges")).body.charges, []);
  assert.equal((await rival("/admin/overview")).status, 403);
  assert.equal((await w.admin("/operator/")).status, 403);
  assert.equal((await rival("/operator/connection", "PUT", { url: "https://example.com/x", token: "abcd" })).status, 200);
  assert.equal((await rival("/operator/")).body.status, "pending", "a new connection needs approval again");
});

test("console: sign-in rules, blocked cross-site requests, encrypted credentials, no live without payments", async () => {
  const w = await connected();
  assert.equal((await w.raw("/api/console/me")).status, 401);
  assert.equal((await w.raw("/api/console/login", "POST", { email: "op@example.com", password: PW })).status, 403, "missing header");
  const ok = await w.enter("/login", { email: "OP@example.com", password: PW });
  assert.match(ok.cookie, /HttpOnly/i);
  assert.match(ok.cookie, /SameSite=Strict/i);
  assert.equal((await w.enter("/register", { company: "Again", phone: "9876543210", email: "op@example.com", password: PW })).body.error, "email_used");
  assert.equal((await w.enter("/register", { company: "Weak", phone: "9876543210", email: "weak@example.com", password: "short" })).body.error, "weak_password");
  await ok.as("/logout", "POST");
  assert.equal((await ok.as("/me")).status, 401);
  assert.ok(!JSON.stringify(w.db.prepare("SELECT * FROM connections").all()).includes("tok-en"));
  assert.ok(!(await w.op("/operator/")).text.includes("tok-en"));
  assert.equal((await w.admin(`/admin/operators/${w.id}`, "PUT", { status: "live", commissionBp: 0 })).body.error, "no_payments");
  assert.equal((await w.admin(`/admin/operators/${w.id}`, "PUT", { status: "sandbox", commissionBp: 9000 })).status, 400);
  assert.ok((await w.admin("/admin/audit")).body.audit.some((a: any) => a.action === "Changed an operator"));
  const page = await fetch(await listen(createApp({ sources: [new SavedListSource("data")], budget: new DailyBudget(1, "/nonexistent/x"), platform: w.p, consoleDir: "web" })) + "/console/");
  assert.match(page.headers.get("content-security-policy")!, /default-src 'self'/);

  const staff = new StaffAccounts(w.db);
  for (let i = 0; i < 8; i++) await assert.rejects(staff.signIn("op@example.com", "wrong"), { code: "wrong_login" });
  await assert.rejects(staff.signIn("op@example.com", PW), { code: "locked" });
});

test("drivers: codes, limits, history moves to the account, sign out, delete", async () => {
  const w = await world(), d = await w.driver(), phone = "+91 98765 43210";
  const start = async (x: typeof d) => { const s = (await x("/sessions", "POST", { requestId: randomUUID(), network: "test", stationId: "T1", connectorId: "1", holdPaise: 50_000 })).body; await until(async () => (await x(`/sessions/${s.id}`)).body.state === "charging"); return s.id as string; };
  const stop = async (x: typeof d, id: string) => { w.clock.t += 60_000; await x(`/sessions/${id}/stop`, "POST"); await until(async () => (await x(`/sessions/${id}`)).body.state === "finished", () => w.p.sessions.tick()); };
  assert.equal((await d("/me/code", "POST", { phone: "12345" })).body.error, "bad_phone");
  assert.equal((await d("/me/code", "POST", { phone })).status, 200);
  assert.equal((await d("/me/code", "POST", { phone: "9876543210" })).body.error, "wait");
  assert.ok(!JSON.stringify(w.db.prepare("SELECT * FROM codes").all()).includes(w.codes[0]!));
  const wrong = w.codes[0] === "000000" ? "111111" : "000000";
  assert.equal((await d("/me/verify", "POST", { phone, code: wrong })).body.error, "wrong_code");
  const a = await start(d);
  assert.equal((await d("/me/verify", "POST", { phone, code: w.codes[0] })).body.error, "charging");
  await stop(d, a);
  w.clock.t += 60_000;
  await d("/me/code", "POST", { phone });
  assert.deepEqual((await d("/me/verify", "POST", { phone, code: w.codes[1] })).body, { signedIn: true, phone: "+919876543210", codeBy: "terminal" });
  assert.equal((await d("/me/verify", "POST", { phone, code: w.codes[1] })).body.error, "code_expired", "a code works once");
  assert.equal((await d("/sessions")).body.past.length, 1);

  const d2 = await w.driver();
  w.clock.t += 60_000;
  await d2("/me/code", "POST", { phone });
  await d2("/me/verify", "POST", { phone, code: w.codes[2] });
  assert.equal((await d2("/sessions")).body.past.length, 1, "same person on a second phone");
  await d2("/support", "POST", { message: "The cable was stuck", sessionId: a });
  assert.equal((await (await w.driver())("/support", "POST", { message: "Not mine", sessionId: a })).status, 404);
  const admin = await w.admin(), [t] = (await admin("/admin/tickets")).body.tickets;
  await admin(`/admin/tickets/${t.id}`, "PUT", { reply: "Sorry, we are checking" });
  assert.equal((await d("/support")).body.tickets[0].reply, "Sorry, we are checking");
  await d2("/me/signout", "POST");
  assert.equal((await d2("/sessions")).body.past.length, 0);
  assert.equal((await d("/me", "DELETE")).body.signedIn, false);
  assert.ok(!JSON.stringify(w.db.prepare("SELECT * FROM users WHERE role = 'driver'").all()).includes("9876543210"));

  const x = await world(), e = await x.driver();
  await e("/me/code", "POST", { phone });
  for (let i = 0; i < 5; i++) x.p.drivers && (await e("/me/verify", "POST", { phone, code: "x" }));
  assert.equal((await e("/me/verify", "POST", { phone, code: x.codes[0] })).body.error, "code_expired", "five wrong tries end it");
});

test("a real network needs a signed-in driver", async () => {
  const w = await world();
  const net = Object.assign(new TestNetwork(w.db), { test: false });
  const p = buildPlatform({ db: w.db, secrets: new Secrets("s".repeat(40)), payments: Object.assign(new TestPayments(w.db), { test: false }), testNetwork: net, fetcher: makeFetcher(), publicUrl: "http://x", sender: null });
  const ask = { requestId: randomUUID(), network: "test", stationId: "T1", connectorId: "1", holdPaise: 50_000 };
  await assert.rejects(p.sessions.start("d", ask), { code: "sign_in" });
});

test("operator addresses cannot reach private networks", async () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::ffff:127.0.0.1", "fe80::1", "fd00::1", "64:ff9b::a00:1", "2002:7f00:1::", "2001:0:1::1", "2001::1"]) assert.equal(isPublic(ip), false, ip);
  for (const ip of ["8.8.8.8", "49.205.1.1", "2606:4700::1111", "2404:6800:4007::1"]) assert.equal(isPublic(ip), true, ip);
  const f = makeFetcher({ timeoutMs: 1500 });
  for (const u of ["https://127.0.0.1/x", "https://localhost/x", "https://[::1]/x", "https://169.254.169.254/latest", "https://2130706433/", "https://0x7f.1/"]) await assert.rejects(f(u), /not on the public internet/, u);
  await assert.rejects(f("http://example.com/"), /https/);
  await assert.rejects(f("https://a:b@example.com/"), /user name/);
  await assert.rejects(f("file:///etc/passwd"), /https/);
});

test("only prices that can be billed exactly are accepted", () => {
  const t = (parts: object[], more = {}) => ({ id: "t", currency: "INR", elements: [{ price_components: parts }], ...more });
  assert.equal(simplePrice(t([{ type: "ENERGY", price: 18.5 }])), 1850);
  assert.equal(simplePrice(t([{ type: "ENERGY", price: 18.5 }, { type: "TIME", price: 0 }])), 1850);
  assert.equal(simplePrice(t([{ type: "ENERGY", price: 18 }, { type: "PARKING_TIME", price: 60 }])), null);
  assert.equal(simplePrice(t([{ type: "FLAT", price: 50 }])), null);
  assert.equal(simplePrice(t([{ type: "ENERGY", price: 1 }], { currency: "EUR" })), null);
  assert.equal(simplePrice(t([{ type: "ENERGY", price: 18 }], { min_price: { excl_vat: 50 } })), null);
  assert.equal(simplePrice(undefined), null);
});

test("sealed credentials cannot be opened for another operator", () => {
  const s = new Secrets("s".repeat(40)), box = s.seal("secret", "a");
  assert.equal(s.open(box, "a"), "secret");
  assert.throws(() => s.open(box, "b"));
  assert.throws(() => new Secrets("short"));
});
