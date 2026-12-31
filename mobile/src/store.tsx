import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Notice, Vehicle } from "./types";

/** Favourites keep only an id. Google does not allow its station names or details to be saved. */
export interface Favourite { source: string; id: string }
interface Saved {
  favourites: Favourite[]; vehicles: Vehicle[]; mainVehicle: string | null; name: string; battery: number; target: number; lastPlace: string; welcomed: boolean;
  /** When the notifications were last opened. */
  seenAt: string;
  /** Chargers to watch: "network/station/connector". */
  watching: string[]; notices: Notice[];
}
const EMPTY: Saved = { favourites: [], vehicles: [], mainVehicle: null, name: "", battery: 50, target: 80, lastPlace: "Hyderabad", welcomed: false, seenAt: "", watching: [], notices: [] };
const KEY = "allvolt.v1";

interface Store extends Saved {
  ready: boolean;
  vehicle: Vehicle | null;
  isFavourite(f: Favourite): boolean;
  toggleFavourite(f: Favourite): void;
  addVehicle(v: Omit<Vehicle, "id">): void;
  updateVehicle(v: Vehicle): void;
  removeVehicle(id: string): void;
  setMainVehicle(id: string): void;
  setName(n: string): void;
  setBattery(n: number): void;
  setTarget(n: number): void;
  setLastPlace(p: string): void;
  welcome(): void;
  markSeen(): void;
  watch(key: string, on: boolean): void;
  addNotice(n: Omit<Notice, "id" | "at">): void;
}
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Saved>(EMPTY);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((t) => { if (!t) return;
        const d = { ...EMPTY, ...JSON.parse(t) } as Saved;
        // Cars added by an earlier version have no battery details.
        setData({ ...d, vehicles: d.vehicles.map((v) => ({ ...v, batteryKwh: v.batteryKwh ?? null, dcKw: v.dcKw ?? null, acKw: v.acKw ?? null })) });
      })
      .catch((e) => console.warn("Saved data could not be read", e))
      .finally(() => { loaded.current = true; setReady(true); });
  }, []);
  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(data)).catch((e) => console.warn("Could not save", e));
  }, [data]);

  const change = useCallback((f: (s: Saved) => Partial<Saved>) => setData((s) => ({ ...s, ...f(s) })), []);
  const same = (a: Favourite) => (b: Favourite) => a.source === b.source && a.id === b.id;

  return (
    <Ctx.Provider value={{
      ...data, ready,
      vehicle: data.vehicles.find((v) => v.id === data.mainVehicle) ?? null,
      isFavourite: (f) => data.favourites.some(same(f)),
      toggleFavourite: (f) => change((s) => ({
        favourites: s.favourites.some(same(f)) ? s.favourites.filter((x) => !same(f)(x)) : [...s.favourites, { source: f.source, id: f.id }],
      })),
      addVehicle: (v) => change((s) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        return { vehicles: [...s.vehicles, { ...v, id }], mainVehicle: s.mainVehicle ?? id };
      }),
      updateVehicle: (v) => change((s) => ({ vehicles: s.vehicles.map((x) => (x.id === v.id ? v : x)) })),
      removeVehicle: (id) => change((s) => {
        const vehicles = s.vehicles.filter((v) => v.id !== id);
        return { vehicles, mainVehicle: s.mainVehicle === id ? vehicles[0]?.id ?? null : s.mainVehicle };
      }),
      setMainVehicle: (id) => change(() => ({ mainVehicle: id })),
      setName: (name) => change(() => ({ name: name.slice(0, 40) })),
      setBattery: (n) => change(() => ({ battery: Math.max(5, Math.min(100, Math.round(n))) })),
      setTarget: (n) => change(() => ({ target: Math.max(20, Math.min(100, Math.round(n))) })),
      setLastPlace: (lastPlace) => change(() => ({ lastPlace })),
      welcome: () => change(() => ({ welcomed: true })),
      markSeen: () => change(() => ({ seenAt: new Date().toISOString() })),
      watch: (k, on) => change((s) => ({ watching: on ? [...new Set([...s.watching, k])] : s.watching.filter((x) => x !== k) })),
      addNotice: (n) => change((s) => ({ notices: [{ ...n, id: `${Date.now()}-${s.notices.length}`, at: new Date().toISOString() }, ...s.notices].slice(0, 30) })),
    }}>{children}</Ctx.Provider>
  );
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("StoreProvider is missing");
  return s;
}
