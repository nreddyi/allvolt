import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { Vehicle } from "./types";

/** Favourites keep only an id. Google does not allow its station names or details to be saved. */
export interface Favourite { source: string; id: string }
interface Saved { favourites: Favourite[]; vehicles: Vehicle[]; mainVehicle: string | null; battery: number }
const EMPTY: Saved = { favourites: [], vehicles: [], mainVehicle: null, battery: 80 };
const KEY = "allvolt.v1";

interface Store extends Saved {
  ready: boolean;
  vehicle: Vehicle | null;
  isFavourite(f: Favourite): boolean;
  toggleFavourite(f: Favourite): void;
  addVehicle(v: Omit<Vehicle, "id">): void;
  removeVehicle(id: string): void;
  setMainVehicle(id: string): void;
  setBattery(n: number): void;
}
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Saved>(EMPTY);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((t) => { if (t) setData({ ...EMPTY, ...JSON.parse(t) }); })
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
      removeVehicle: (id) => change((s) => {
        const vehicles = s.vehicles.filter((v) => v.id !== id);
        return { vehicles, mainVehicle: s.mainVehicle === id ? vehicles[0]?.id ?? null : s.mainVehicle };
      }),
      setMainVehicle: (id) => change(() => ({ mainVehicle: id })),
      setBattery: (n) => change(() => ({ battery: Math.max(5, Math.min(100, n)) })),
    }}>{children}</Ctx.Provider>
  );
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("StoreProvider is missing");
  return s;
}
