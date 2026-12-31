import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { StaffAccounts, terminalSender } from "./accounts.ts";
import { createApp } from "./app.ts";
import { DailyBudget } from "./budget.ts";
import { TestNetwork, TestPayments } from "./charging/testNetwork.ts";
import { openDb } from "./db.ts";
import { mockGoogle } from "./mockGoogle.ts";
import { makeFetcher } from "./ocpi/safeFetch.ts";
import { buildPlatform } from "./platform.ts";
import { newToken, Secrets } from "./security.ts";
import { GoogleSource } from "./sources/google.ts";
import { SavedListSource } from "./sources/savedList.ts";
import { AppError } from "./types.ts";

const root = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
if (existsSync(root(".env"))) process.loadEnvFile(root(".env"));

const whole = (name: string, fallback: number) => {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  if (!/^\d+$/.test(raw)) {
    console.error(`${name} in .env must be a whole number, but it is "${raw}".`);
    process.exit(1);
  }
  return Number(raw);
};

const key = process.env.GOOGLE_MAPS_API_KEY?.trim() ?? "";
const budget = new DailyBudget(whole("DAILY_GOOGLE_LIMIT", 100), root("usage.json"));
const production = process.env.NODE_ENV === "production";
const db = openDb(root("allvolt.db"));

if (process.argv[2] === "admin") {
  // npm run admin -- you@example.com
  const password = newToken().slice(0, 20);
  await new StaffAccounts(db).setAdmin(process.argv[3] ?? "", password).then(
    () => console.log(`\nAdmin ready. Sign in at /console with\n  Email: ${process.argv[3]}\n  Password: ${password}\nKeep it somewhere safe. It is not shown again.\n`),
    (e) => { console.error(e instanceof AppError ? e.message : e); process.exitCode = 1; });
  process.exit();
}

const port = whole("PORT", 3000), publicUrl = (process.env.PUBLIC_URL?.trim() || `http://localhost:${port}`).replace(/\/+$/, "");
if (production && !publicUrl.startsWith("https://")) throw new Error("Set PUBLIC_URL to your https address before running in production.");
// The pretend network is never on by accident on a public server.
const testSetting = process.env.TEST_NETWORK?.trim().toLowerCase();
const useTest = testSetting ? testSetting === "yes" : !production;
const saved = new SavedListSource(root("data"));
// A real key always wins. Made-up stations are never shown by a public server.
const wantsPretend = /^(yes|true|1)$/i.test(process.env.PRETEND_GOOGLE?.trim() ?? ""), pretend = wantsPretend && !key && !production;
if (wantsPretend && !pretend) console.warn(`PRETEND_GOOGLE is ignored, because ${key ? "a real Google key is set" : "this is a production server"}.`);
const mock = pretend ? mockGoogle(root("data"), saved) : null;
const live = key ? new GoogleSource({ key, budget }) : mock ? new GoogleSource({ key: "pretend", budget: { spend() {} }, pretend: mock }) : null;

const platform = buildPlatform({
  db, publicUrl, payments: new TestPayments(db), testNetwork: useTest ? new TestNetwork(db, whole("TEST_SPEED", 60), Date.now, mock?.station) : null,
  secrets: Secrets.load(process.env.APP_SECRET?.trim(), root("secret.key"), production),
  fetcher: makeFetcher({ allowThisComputer: !production }),
  // Codes appear in this window until an SMS company is connected.
  sender: production ? null : terminalSender,
});
const { sessions } = platform;
// Rounds may overlap, so one slow network cannot hold up the others. A charge is never worked on twice at once.
setInterval(() => void sessions.tick().catch((e) => console.error("Tick:", e)), 1000);

// ALLOW_PHONE=yes lets devices on the same Wi-Fi reach the server, which the app on a phone needs.
const host = /^(yes|true|1)$/i.test(process.env.ALLOW_PHONE?.trim() ?? "") ? "0.0.0.0" : "127.0.0.1";

const server = createApp({
  sources: live ? [live, saved] : [saved],
  budget,
  platform,
  consoleDir: root("web"),
  secure: publicUrl.startsWith("https://"),
  prototypeDir: root("../prototype"),
  stationsFile: root("data/stations.json"),
}).listen(port, host);
server.on("listening", () => {
  console.log(`\nAllvolt backend is running on port ${port}. Console: http://localhost:${port}/console  Prototype: http://localhost:${port}`);
  if (host === "0.0.0.0") console.log("Devices on your Wi-Fi can reach it. Use this only on a network you trust.");
  if (useTest) console.log("Test charging network is on. No electricity or money is involved.");
  console.log(key ? `Live search is on. ${budget.left} Google requests left today.\n` : pretend ? "Pretend Google Maps is on. All stations are made up.\n" : "No Google key in .env yet, so searches use the saved station list.\n");
});
server.on("error", (e: NodeJS.ErrnoException) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${port} is already in use. Set another PORT in .env.` : e.message);
  process.exit(1);
});
