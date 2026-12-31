import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { createApp } from "../src/app.ts";
import { DailyBudget } from "../src/budget.ts";
import { bill, whFor } from "../src/charging/money.ts";
import { Bookings } from "../src/charging/bookings.ts";
import { Sessions } from "../src/charging/sessions.ts";
import { TestNetwork, TestPayments } from "../src/charging/testNetwork.ts";
import { mockGoogle } from "../src/mockGoogle.ts";
import { openDb } from "../src/db.ts";
import { buildPlatform } from "../src/platform.ts";
import { Secrets } from "../src/security.ts";
import { SavedListSource } from "../src/sources/savedList.ts";

const open: Server[] = [];
after(() => open.forEach((s) => s.close()));
const settle = () => new Promise((r) => setTimeout(r, 5));

function world() {
  const db = openDb(":memory:");
  const clock = { t: 1_800_000_000_000 };
  const now = () => clock.t;
  const net = new TestNetwork(db, 1, now), pay = new TestPayments(db);
  const make = () => new Sessions({ db, networks: () => [net], network: () => net, payments: pay, now, replyMs: 30, giveUpMs: 1000 });
  let n = 0;
  const device = () => `driver-${++n}`;
  const money = (id: string) => ({ ...(db.prepare("SELECT held, taken, state FROM test_payments WHERE session_id = ?").get(id) as object) });
  const ask = (x = {}) => ({ requestId: randomUUID(), network: "test", stationId: "T1", connectorId: "1", holdPaise: 50_000, ...x });
  return { db, clock, net, pay, make, s: make(), device, money, ask };
}

test("bill: whole paise, GST added, never above the hold", () => {
  assert.deepEqual(bill(20_700, 2300, 60_000), { energyPaise: 47_610, gstPaise: 8_570, totalPaise: 56_180 });
  assert.deepEqual(bill(0, 1900, 50_000), { energyPaise: 0, gstPaise: 0, totalPaise: 0 });
  assert.equal(bill(99_000, 1900, 50_000).totalPaise, 50_000);
  for (const hold of [5_000, 12_345, 50_000, 200_000]) for (const rate of [1200, 1650, 2300]) {
    const b = bill(whFor(hold, rate), rate, hold);
    assert.ok(b.totalPaise <= hold && hold - b.totalPaise < 5, `${hold} ${rate} ${b.totalPaise}`);
    assert.equal(b.energyPaise + b.gstPaise, b.totalPaise);
  }
});

test("a normal charge: hold, energy, stop, exact bill, rest released", async () => {
  const w = world(), me = w.device();
  const a = await w.s.start(me, w.ask());
  await settle();
  assert.equal(w.s.get(me, a.id).state, "charging");
  w.clock.t += 600_000;
  await w.s.tick();
  const mid = w.s.get(me, a.id);
  assert.deepEqual([mid.wh, mid.totalPaise, mid.billIsFinal], [10_000, 22_420, false]);
  w.s.stop(me, a.id);
  w.s.stop(me, a.id);
  await settle();
  const end = w.s.get(me, a.id);
  assert.deepEqual([end.state, end.totalPaise, end.billIsFinal, end.endReason], ["finished", 22_420, true, "driver"]);
  assert.deepEqual(w.money(a.id), { held: 50_000, taken: 22_420, state: "captured" });
  w.clock.t += 600_000;
  await w.s.tick();
  assert.equal(w.s.get(me, a.id).totalPaise, 22_420);
  assert.equal(w.s.active(me), null);
});

test("stops itself at the spending limit and never bills more", async () => {
  const w = world(), me = w.device(), a = await w.s.start(me, w.ask({ holdPaise: 10_000 }));
  await settle();
  w.clock.t += 3_600_000;
  await w.s.tick();
  await w.s.tick();
  const end = w.s.get(me, a.id);
  assert.deepEqual([end.state, end.endReason, end.totalPaise], ["finished", "charger", 10_000]);

  // With normal one-second checks it stops just past the limit, and the driver still pays no more than the hold.
  const b = await w.s.start(me, w.ask({ holdPaise: 10_000 }));
  await settle();
  for (let i = 0; i < 600 && w.s.active(me); i++) { w.clock.t += 1000; await w.s.tick(); }
  const cut = w.s.get(me, b.id);
  assert.deepEqual([cut.state, cut.endReason, cut.totalPaise], ["finished", "limit", 10_000]);
  assert.ok(cut.wh - whFor(10_000, 1900) < 40);
});

test("one charge per driver and per charger; repeating a request does not start twice", async () => {
  const w = world(), me = w.device(), other = w.device(), q = w.ask();
  const [a, b] = await Promise.all([w.s.start(me, q), w.s.start(me, q)]);
  assert.equal(a.id, b.id);
  await settle();
  await assert.rejects(w.s.start(me, w.ask({ connectorId: "2" })), { code: "already_charging" });
  await assert.rejects(w.s.start(other, w.ask()), { code: "connector_busy" });
  await assert.rejects(w.s.start(other, w.ask({ connectorId: "3" })), { code: "connector_busy" });
  const race = await Promise.allSettled([w.s.start(other, w.ask({ connectorId: "2" })), w.s.start(w.device(), w.ask({ connectorId: "2" }))]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  assert.throws(() => w.s.get(other, a.id), { code: "no_session" });
  assert.throws(() => w.s.stop(other, a.id), { code: "no_session" });
});

test("refused or silent chargers cost nothing, and the driver can try again", async () => {
  const w = world(), me = w.device();
  const a = await w.s.start(me, w.ask({ stationId: "T2", connectorId: "2" }));
  await settle();
  assert.equal(w.s.get(me, a.id).state, "failed");
  const b = await w.s.start(me, w.ask({ stationId: "T2", connectorId: "3" }));
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(w.s.get(me, b.id).state, "checking");
  await w.s.tick();
  const end = w.s.get(me, b.id);
  assert.deepEqual([end.state, end.totalPaise], ["failed", 0]);
  assert.match(end.failure!, /did not reply/);
  for (const id of [a.id, b.id]) assert.deepEqual(w.money(id), { held: 50_000, taken: 0, state: "released" });
  assert.equal((await w.s.start(me, w.ask())).state, "pending");
});

test("a late answer: the charge had started, so it is tracked and billed", async () => {
  const w = world(), me = w.device(), real = w.net.start.bind(w.net);
  w.net.start = async (...a) => { await real(...a); return new Promise(() => {}); };
  const a = await w.s.start(me, w.ask());
  await new Promise((r) => setTimeout(r, 60));
  await w.s.tick();
  assert.equal(w.s.get(me, a.id).state, "charging");
});

test("network outage: the charge is kept, and billed when it comes back", async () => {
  const w = world(), me = w.device(), a = await w.s.start(me, w.ask()), read = w.net.read;
  await settle();
  w.net.read = async () => { throw new Error("down"); };
  w.clock.t += 60_000;
  w.s.stop(me, a.id);
  await settle();
  await w.s.tick();
  assert.equal(w.s.get(me, a.id).state, "stopping");
  w.net.read = read;
  await w.s.tick();
  assert.deepEqual([w.s.get(me, a.id).state, w.s.get(me, a.id).wh], ["finished", 1000]);
});

test("payment trouble at the end is retried and taken once", async () => {
  const w = world(), me = w.device(), a = await w.s.start(me, w.ask()), capture = w.pay.capture.bind(w.pay);
  let calls = 0;
  w.pay.capture = async (...x) => { calls++; if (calls < 3) { if (calls === 2) await capture(...x); throw new Error("bank down"); } return capture(...x); };
  await settle();
  w.clock.t += 60_000;
  w.s.stop(me, a.id);
  await settle();
  assert.equal(w.s.get(me, a.id).state, "billing");
  await w.s.tick();
  await w.s.tick();
  assert.equal(w.s.get(me, a.id).state, "finished");
  assert.deepEqual(w.money(a.id), { held: 50_000, taken: 2242, state: "captured" });
});

test("server restart: a new server picks up the charge", async () => {
  const w = world(), me = w.device(), a = await w.s.start(me, w.ask());
  await settle();
  const again = w.make();
  w.clock.t += 60_000;
  await again.tick();
  assert.equal(again.get(me, a.id).wh, 1000);
  again.stop(me, a.id);
  await settle();
  assert.equal(again.get(me, a.id).state, "finished");
});

test("test and real money cannot be mixed", async () => {
  const w = world();
  w.net.test = false;
  await assert.rejects(w.s.start(w.device(), w.ask(), true), { code: "no_payments" });
});

test("web API: needs a device, checks input, runs a charge", async () => {
  const w = world();
  const app = createServer(createApp({ sources: [new SavedListSource("data")], budget: new DailyBudget(1, "/nonexistent/x"), platform: { ...buildPlatform({ db: w.db, secrets: new Secrets("x".repeat(40)), payments: w.pay, testNetwork: w.net, fetcher: async () => { throw new Error("offline"); }, publicUrl: "http://localhost", sender: null }), sessions: w.s } }));
  await new Promise<void>((r) => app.listen(0, "127.0.0.1", () => r()));
  open.push(app);
  const base = `http://127.0.0.1:${(app.address() as AddressInfo).port}/api`;
  const call = async (path: string, init: RequestInit = {}) => { const r = await fetch(base + path, init); return { status: r.status, body: await r.json() }; };
  assert.equal((await call("/sessions")).status, 401);
  const token = (await call("/devices", { method: "POST" })).body.token;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const post = (b: unknown) => call("/sessions", { method: "POST", headers, body: typeof b === "string" ? b : JSON.stringify(b) });
  assert.equal((await post("{bad")).status, 400);
  assert.equal((await post(w.ask({ holdPaise: 1 }))).body.error, "bad_amount");
  assert.equal((await post(w.ask({ holdPaise: "50000" }))).body.error, "bad_amount");
  assert.equal((await post(w.ask({ stationId: "nope" }))).status, 404);
  const s = await post(w.ask());
  assert.equal(s.status, 202);
  await settle();
  w.clock.t += 60_000;
  assert.equal((await call(`/sessions/${s.body.id}/stop`, { method: "POST", headers })).status, 200);
  await settle();
  const list = (await call("/sessions", { headers })).body;
  assert.deepEqual([list.active, list.past.length, list.past[0].totalPaise], [null, 1, 2242]);
  assert.equal(list.past[0].device_id, undefined);
  const q = (await call("/charging/quote?network=test&station=T1&connector=1&holdPaise=50000")).body;
  assert.ok(q.totalPaise <= 50_000 && q.maxWh > 22_000);
  const pre = await fetch(`${base}/sessions`, { method: "OPTIONS", headers: { Origin: "http://localhost:8081" } });
  assert.equal(pre.headers.get("access-control-allow-headers"), "Authorization, Content-Type");
});

test("a busy charger shows how full the car is and the time left, then becomes free", async () => {
  const w = world(), me = w.device(), look = async (id: string) => (await w.net.station("T1"))!.connectors.find((c) => c.id === id)!;
  assert.deepEqual((await look("3")).inUse, { battery: 52, minutesLeft: 3 });
  w.clock.t += 120_000;
  assert.deepEqual((await look("3")).inUse, { battery: 70, minutesLeft: 1 });
  w.clock.t += 60_000;
  assert.equal((await look("3")).status, "free");
  await w.s.start(me, w.ask());
  await settle();
  w.clock.t += 600_000;
  assert.deepEqual((await look("1")).inUse, { battery: 52, minutesLeft: 22 });
  await w.s.start(w.device(), w.ask({ connectorId: "2" }));
  await settle();
  assert.deepEqual((await look("2")).inUse, { battery: null, minutesLeft: null });
});

test("bookings: one driver per slot, kept for them, and used up by their charge", async () => {
  const w = world(), a = w.device(), b = w.device();
  const s: Sessions = new Sessions({ db: w.db, networks: () => [w.net], network: () => w.net, payments: w.pay, now: () => w.clock.t, bookings: () => k });
  const k: Bookings = new Bookings(w.db, (n, x, c) => s.find(n, x, c), () => w.clock.t);
  const day = new Date(w.clock.t + 19_800_000).toISOString().slice(0, 10), slots = await k.slots("test", "T1", "1", day);
  assert.ok(slots.length > 3 && slots.every((x) => x.free && Date.parse(x.start) > w.clock.t));
  const q = { network: "test", stationId: "T1", connectorId: "1", start: slots[1]!.start }, mine = await k.book(a, q);
  assert.equal((await k.book(a, q)).id, mine.id, "asking twice is one booking");
  assert.equal((await k.slots("test", "T1", "1", day))[1]!.free, false);
  await assert.rejects(k.book(b, q), /just booked/);
  await assert.rejects(k.book(a, { ...q, connectorId: "2" }), /already have a booking/);
  await assert.rejects(k.book(b, { ...q, start: new Date(w.clock.t + 1000).toISOString() }), /cannot be booked/);
  await assert.rejects(k.slots("test", "T1", "1", "2020-01-01"), /next 7 days/);
  k.cancel(b, mine.id);
  assert.equal(k.list(a).length, 1, "nobody else can cancel it");

  w.clock.t = Date.parse(q.start) + 60_000;
  await assert.rejects(s.start(b, w.ask()), /booked by someone else/);
  const run = await s.start(a, w.ask());
  await settle();
  assert.equal(s.get(a, run.id).state, "charging");
  assert.equal(k.list(a).length, 0);
});

test("a charger nobody came for is free again after 15 minutes", async () => {
  const w = world(), s: Sessions = new Sessions({ db: w.db, networks: () => [w.net], network: () => w.net, payments: w.pay, now: () => w.clock.t, bookings: () => k });
  const k: Bookings = new Bookings(w.db, (n, x, c) => s.find(n, x, c), () => w.clock.t), start = new Date(Math.ceil(w.clock.t / 1_800_000 + 1) * 1_800_000).toISOString();
  await k.book(w.device(), { network: "test", stationId: "T1", connectorId: "1", start });
  w.clock.t = Date.parse(start) + 16 * 60_000;
  assert.equal((await s.start(w.device(), w.ask())).state, "pending");
});

test("made-up stations from the pretend Google can be charged at", async () => {
  const w = world(), saved = new SavedListSource("data"), mock = mockGoogle("data", saved, () => w.clock.t), net = new TestNetwork(w.db, 1, () => w.clock.t, mock.station);
  const s = new Sessions({ db: w.db, networks: () => [net], network: () => net, payments: w.pay, now: () => w.clock.t });
  let id = "", c = "";
  for (let i = 430; i < 445 && !id; i++) { const st = mock.station(`demo_${i}_1961`), k = st?.connectors.find((x) => x.status === "free" && x.type === "CCS2"); if (st && k) { id = st.id; c = k.id; } }
  const me = w.device(), run = await s.start(me, w.ask({ stationId: id, connectorId: c }));
  await settle();
  assert.equal((await s.station("test", id)).station.connectors.find((x) => x.id === c)!.status, "busy");
  w.clock.t += 600_000;
  await s.tick();
  s.stop(me, run.id);
  await settle();
  const end = s.get(me, run.id);
  assert.ok(end.state === "finished" && end.wh > 0 && /^Demo /.test(end.stationName));
});
