import Constants from "expo-constants";
import { Platform } from "react-native";
import type { SearchResult, SourceInfo, Station } from "./types";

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

async function get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const query = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20_000);
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}${query ? `?${query}` : ""}`, { signal: stop.signal });
  } catch {
    throw new Error("The server did not answer. Check your connection, and that the backend is running.");
  } finally {
    clearTimeout(timer);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) throw new Error(body?.message ?? "The server had a problem. Try again.");
  return body as T;
}

export const api = {
  near: (place: string) => get<SearchResult>("/api/stations/near", { place }),
  nearMe: (lat: number, lng: number) => get<SearchResult>("/api/stations/near", { lat: String(lat), lng: String(lng) }),
  between: (from: string, to: string) => get<SearchResult>("/api/stations/between", { from, to }),
  station: (source: string, id: string) =>
    get<SourceInfo & { station: Station }>(`/api/stations/${encodeURIComponent(source)}/${encodeURIComponent(id)}`),
};
