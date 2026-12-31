import Constants from "expo-constants";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Booking, ChargeStation, Me, NetworkInfo, Slot, Network, Quote, SearchResult, Session, SourceInfo, Station, Ticket } from "./types";

/**
 * Where the backend is. In development it is the computer running Expo.
 * A released app must be built with EXPO_PUBLIC_API_URL set to your https address.
 */
function baseUrl(): string {
  const set = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (set) return set.replace(/\/+$/, "");
  if (!__DEV__) throw new Error("This version of the app has no server address.");
  const host = Platform.OS === "web" ? globalThis.location?.hostname : Constants.expoConfig?.hostUri?.split(":")[0];
  return `http://${host || "localhost"}:3000`;
}

export class ApiError extends Error {
  /** code is null when no answer arrived, so the request may or may not have worked. */
  constructor(message: string, public code: string | null) { super(message); }
}

async function get<T>(path: string, params: Record<string, string> = {}, init: RequestInit = {}): Promise<T> {
  const query = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20_000);
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}${query ? `?${query}` : ""}`, { ...init, signal: stop.signal });
  } catch {
    throw new ApiError("The server did not answer. Check your connection, and that the backend is running.", null);
  } finally {
    clearTimeout(timer);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new ApiError(body?.message ?? "The server had a problem. Try again.", body?.error ?? null);
  return body as T;
}

const TOKEN = "allvolt.device";
let registering: Promise<string> | null = null;
async function token(fresh = false): Promise<string> {
  const saved = fresh ? null : await AsyncStorage.getItem(TOKEN);
  if (saved) return saved;
  registering ??= get<{ token: string }>("/api/devices", {}, { method: "POST" })
    .then(async (r) => { await AsyncStorage.setItem(TOKEN, r.token); return r.token; })
    .finally(() => { registering = null; });
  return registering;
}
/** Requests about this person's own charges. */
async function mine<T>(path: string, method = "GET", body?: object): Promise<T> {
  const send = async (t: string) => get<T>(path, {}, {
    method, headers: { Authorization: `Bearer ${t}`, ...(body && { "Content-Type": "application/json" }) }, ...(body && { body: JSON.stringify(body) }),
  });
  try {
    return await send(await token());
  } catch (e) {
    if (e instanceof ApiError && e.code === "no_device") return send(await token(true));
    throw e;
  }
}

export const api = {
  health: () => get<{ live: boolean; pretend: boolean }>("/api/health"),
  networks: () => get<{ networks: Network[] }>("/api/charging/networks"),
  quote: (network: string, station: string, connector: string, holdPaise: number) =>
    get<Quote>("/api/charging/quote", { network, station, connector, holdPaise: String(holdPaise) }),
  chargeStation: (network: string, station: string) => get<{ network: NetworkInfo; station: ChargeStation }>("/api/charging/station", { network, station }),
  slots: (network: string, station: string, connector: string, day: string) => get<{ slots: Slot[] }>("/api/bookings/slots", { network, station, connector, day }),
  bookings: () => mine<{ bookings: Booking[] }>("/api/bookings"),
  book: (b: { network: string; stationId: string; connectorId: string; start: string }) => mine<Booking>("/api/bookings", "POST", b),
  cancelBooking: (id: string) => mine<{ bookings: Booking[] }>(`/api/bookings/${encodeURIComponent(id)}`, "DELETE"),
  sessions: () => mine<{ active: Session | null; past: Session[] }>("/api/sessions"),
  session: (id: string) => mine<Session>(`/api/sessions/${encodeURIComponent(id)}`),
  me: () => mine<Me>("/api/me"),
  sendCode: (phone: string) => mine<{ sentBy: "sms" | "terminal" }>("/api/me/code", "POST", { phone }),
  verify: (phone: string, code: string) => mine<Me>("/api/me/verify", "POST", { phone, code }),
  signOut: () => mine<Me>("/api/me/signout", "POST"),
  deleteAccount: () => mine<Me>("/api/me", "DELETE"),
  tickets: () => mine<{ tickets: Ticket[] }>("/api/support"),
  askForHelp: (message: string, sessionId?: string) => mine<{ ok: true }>("/api/support", "POST", { message, sessionId }),
  startCharge: (b: { requestId: string; network: string; stationId: string; connectorId: string; holdPaise: number }) => mine<Session>("/api/sessions", "POST", b),
  stopCharge: (id: string) => mine<Session>(`/api/sessions/${encodeURIComponent(id)}/stop`, "POST"),
  near: (place: string) => get<SearchResult>("/api/stations/near", { place }),
  nearMe: (lat: number, lng: number) => get<SearchResult>("/api/stations/near", { lat: String(lat), lng: String(lng) }),
  between: (from: string, to: string) => get<SearchResult>("/api/stations/between", { from, to }),
  station: (source: string, id: string) =>
    get<SourceInfo & { station: Station }>(`/api/stations/${encodeURIComponent(source)}/${encodeURIComponent(id)}`),
};
