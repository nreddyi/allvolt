import express, { type NextFunction, type Request, type Response } from "express";
import type { DailyBudget } from "./budget.ts";
import { consoleApi } from "./console.ts";
import { ocpiReceiver } from "./ocpi/receiver.ts";
import type { Platform } from "./platform.ts";
import { AppError, type Position, type StationSource } from "./types.ts";

export interface AppOptions {
  /** The first source is used for searches. The others can still look up a saved station by id. */
  sources: [StationSource, ...StationSource[]];
  budget: DailyBudget;
  /** Leave out to run without charging. */
  platform?: Platform;
  /** Folder with the web console. */
  consoleDir?: string;
  /** True when the server is reached over https. */
  secure?: boolean;
  /** Folder with the clickable prototype, and the station list it reads. */
  prototypeDir?: string;
  stationsFile?: string;
  /** Searches one visitor may make per minute. */
  perMinute?: number;
  /** Sign-in codes, passwords and connection checks one visitor may ask for per minute. */
  sensitivePerMinute?: number;
}

/** The app's web version in development. Phones do not need this. */
const DEV_ORIGINS = new Set(["http://localhost:8081", "http://127.0.0.1:8081"]);

export function createApp({ sources, budget, platform, consoleDir, secure = false, prototypeDir, stationsFile, perMinute = 30, sensitivePerMinute = 10 }: AppOptions) {
  const app = express();
  app.disable("x-powered-by");
  const main = sources[0];
  const about = { source: main.id, live: main.live, pretend: !!main.pretend, attribution: main.attribution, notice: main.notice };

  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store").set("Vary", "Origin");
    if (req.headers.origin && DEV_ORIGINS.has(req.headers.origin)) {
      res.set({ "Access-Control-Allow-Origin": req.headers.origin, "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, DELETE" });
      if (req.method === "OPTIONS") return void res.sendStatus(204);
    }
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, ...about, searchesLeftToday: main.live && !main.pretend ? budget.left : null });
  });

  const limit = perMinuteLimit(perMinute);
  const reply = (res: Response, body: object) => res.json({ ...about, fetchedAt: new Date().toISOString(), ...body });

  app.get("/api/stations/near", limit, async (req, res) => {
    const place = req.query.lat !== undefined || req.query.lng !== undefined
      ? position(req.query.lat, req.query.lng)
      : text(req.query.place, "place");
    reply(res, { stations: await main.near(place) });
  });

  app.get("/api/stations/between", limit, async (req, res) => {
    const from = text(req.query.from, "from"), to = text(req.query.to, "to");
    if (from.toLowerCase() === to.toLowerCase()) throw new AppError(400, "same_place", "Choose two different places.");
    reply(res, await main.between(from, to));
  });

  app.get("/api/stations/:source/:id", limit, async (req, res) => {
    const src = sources.find((s) => s.id === req.params.source);
    const station = src && (await src.byId(String(req.params.id)));
    if (!src || !station) throw new AppError(404, "no_station", "This station is no longer listed.");
    res.json({ source: src.id, live: src.live, pretend: !!src.pretend, attribution: src.attribution, notice: src.notice, fetchedAt: new Date().toISOString(), station });
  });

  if (platform) {
    const { bookings, sessions, drivers, support, db, store, staff, registry, publicUrl } = platform;
    const often = perMinuteLimit(240), few = perMinuteLimit(sensitivePerMinute);
    const me = (req: Request) => drivers.caller(req.headers.authorization);

    app.use("/api/console", often, consoleApi({ db, staff, registry, publicUrl, secureCookie: secure, loginLimit: few }));
    app.use("/ocpi", perMinuteLimit(1200), ocpiReceiver(db, store, publicUrl, (ref) => sessions.nudge(ref)));

    app.use("/api", express.json({ limit: "5kb" }));
    app.post("/api/devices", limit, (_req, res) => { res.status(201).json({ token: drivers.newDevice() }); });
    app.get("/api/me", often, (req, res) => { res.json(drivers.me(me(req))); });
    app.post("/api/me/code", few, async (req, res) => { me(req); res.json(await drivers.sendCode(req.body?.phone)); });
    app.post("/api/me/verify", few, (req, res) => { drivers.verify(me(req), req.body?.phone, req.body?.code); res.json(drivers.me(me(req))); });
    app.post("/api/me/signout", often, (req, res) => { drivers.signOut(me(req)); res.json(drivers.me(me(req))); });
    app.delete("/api/me", few, (req, res) => { drivers.deleteAccount(me(req)); res.json(drivers.me(me(req))); });
    app.get("/api/support", often, (req, res) => { res.json({ tickets: support.list(me(req).ownerId) }); });
    app.post("/api/support", few, (req, res) => { support.create(me(req).ownerId, req.body?.message, req.body?.sessionId); res.status(201).json({ ok: true }); });

    app.get("/api/charging/networks", often, async (_req, res) => {
      // One operator being offline must not hide the others.
      res.json({ networks: await Promise.all(sessions.networks.map(async (n) => ({
        id: n.id, name: n.name, test: n.test, pretend: n.id === "test",
        ...(await n.stations().then((stations) => ({ stations, available: true }), () => ({ stations: [], available: false }))),
      }))) });
    });
    app.get("/api/charging/quote", often, async (req, res) => {
      const q = req.query;
      res.json(await sessions.quote(text(q.network, "network", 1), text(q.station, "station", 1), text(q.connector, "connector", 1), Number(q.holdPaise)));
    });
    app.get("/api/charging/station", often, async (req, res) => { res.json(await sessions.station(text(req.query.network, "network", 1), text(req.query.station, "station", 1))); });
    app.get("/api/bookings/slots", often, async (req, res) => {
      const q = req.query;
      res.json({ slots: await bookings.slots(text(q.network, "network", 1), text(q.station, "station", 1), text(q.connector, "connector", 1), text(q.day, "day")) });
    });
    app.get("/api/bookings", often, (req, res) => { res.json({ bookings: bookings.list(me(req).ownerId) }); });
    app.post("/api/bookings", limit, async (req, res) => {
      const b = req.body ?? {};
      res.status(201).json(await bookings.book(me(req).ownerId, { network: text(b.network, "network", 1), stationId: text(b.stationId, "station", 1), connectorId: text(b.connectorId, "connector", 1), start: text(b.start, "start") }));
    });
    app.delete("/api/bookings/:id", often, (req, res) => { const id = me(req).ownerId; bookings.cancel(id, String(req.params.id)); res.json({ bookings: bookings.list(id) }); });
    app.get("/api/sessions", often, (req, res) => {
      const id = me(req).ownerId;
      res.json({ active: sessions.active(id), past: sessions.history(id) });
    });
    app.post("/api/sessions", limit, async (req, res) => {
      const c = me(req), b = req.body ?? {};
      res.status(202).json(await sessions.start(c.ownerId, {
        requestId: text(b.requestId, "requestId", 8), network: text(b.network, "network", 1), stationId: text(b.stationId, "station", 1),
        connectorId: text(b.connectorId, "connector", 1), holdPaise: b.holdPaise,
      }, c.signedIn));
    });
    app.get("/api/sessions/:id", often, (req, res) => { res.json(sessions.get(me(req).ownerId, String(req.params.id))); });
    app.post("/api/sessions/:id/stop", often, (req, res) => { res.json(sessions.stop(me(req).ownerId, String(req.params.id))); });
  }

  app.use("/api", () => {
    throw new AppError(404, "not_found", "There is no such address in this API.");
  });
  if (consoleDir) {
    app.use("/console", (_req, res, next) => {
      res.set({ "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
      next();
    }, express.static(consoleDir));
  }
  if (stationsFile) app.get("/stations.json", (_req, res) => res.sendFile(stationsFile));
  if (prototypeDir) app.use(express.static(prototypeDir));

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.status).json({ error: err.code, message: err.message });
      return;
    }
    if (err instanceof Error && "status" in err && typeof err.status === "number" && err.status < 500) {
      res.status(err.status).json({ error: "bad_input", message: "The request could not be read." });
      return;
    }
    console.error(err);
    res.status(500).json({ error: "server_error", message: "Something went wrong on the server." });
  });
  return app;
}

function text(value: unknown, name: string, min = 2): string {
  const s = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (s.length < min || s.length > 150) throw new AppError(400, "bad_input", `Enter "${name}" (${min} to 150 characters).`);
  return s;
}

function position(lat: unknown, lng: unknown): Position {
  const num = (v: unknown) => (typeof v === "string" && v.trim() ? Number(v) : NaN);
  const p = { lat: num(lat), lng: num(lng) };
  if (!(Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180)) throw new AppError(400, "bad_input", "That location is not valid.");
  return p;
}

function perMinuteLimit(max: number) {
  const seen = new Map<string, { start: number; n: number }>();
  return (req: Request, _res: Response, next: NextFunction) => {
    const now = Date.now();
    for (const [k, v] of seen) if (now - v.start > 60_000) seen.delete(k);
    const key = req.ip ?? "?";
    const e = seen.get(key) ?? { start: now, n: 0 };
    seen.set(key, e);
    if (++e.n > max) throw new AppError(429, "too_fast", "Too many searches in a minute. Wait a little and try again.");
    next();
  };
}
