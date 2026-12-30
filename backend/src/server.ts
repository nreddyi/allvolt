import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { DailyBudget } from "./budget.ts";
import { GoogleSource } from "./sources/google.ts";
import { SavedListSource } from "./sources/savedList.ts";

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
const port = whole("PORT", 3000);
const budget = new DailyBudget(whole("DAILY_GOOGLE_LIMIT", 100), root("usage.json"));
const saved = new SavedListSource(root("data"));
// ALLOW_PHONE=yes lets devices on the same Wi-Fi reach the server, which the app on a phone needs.
const host = /^(yes|true|1)$/i.test(process.env.ALLOW_PHONE?.trim() ?? "") ? "0.0.0.0" : "127.0.0.1";

const server = createApp({
  sources: key ? [new GoogleSource({ key, budget }), saved] : [saved],
  budget,
  prototypeDir: root("../prototype"),
  stationsFile: root("data/stations.json"),
}).listen(port, host);
server.on("listening", () => {
  console.log(`\nAllvolt backend is running on port ${port}. Prototype: http://localhost:${port}`);
  if (host === "0.0.0.0") console.log("Devices on your Wi-Fi can reach it. Use this only on a network you trust.");
  console.log(key ? `Live search is on. ${budget.left} Google requests left today.\n` : "No Google key in .env yet, so searches use the saved station list.\n");
});
server.on("error", (e: NodeJS.ErrnoException) => {
  console.error(e.code === "EADDRINUSE" ? `Port ${port} is already in use. Set another PORT in .env.` : e.message);
  process.exit(1);
});
