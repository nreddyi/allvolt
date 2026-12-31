import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { useStore } from "./store";
import type { Position, SearchResult } from "./types";
import { whereAmI } from "./whereAmI";

/** Stations near the last place searched, or near the phone. Live searches cost money, so those wait for a tap. */
export function useNearby() {
  const { lastPlace, ready } = useStore();
  const [data, setData] = useState<SearchResult>(), [me, setMe] = useState<Position | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false);
  const turn = useRef(0);
  const load = useCallback(async (job: () => Promise<{ r: SearchResult; me: Position | null } | string>) => {
    const mine = ++turn.current;
    setBusy(true); setError(""); setAsk(false);
    try {
      const x = await job();
      if (mine !== turn.current) return;
      if (typeof x === "string") setError(x); else { setData(x.r); setMe(x.me); }
    } catch (e) { if (mine === turn.current) setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { if (mine === turn.current) setBusy(false); }
  }, []);
  const byPlace = useCallback(() => load(async () => ({ r: await api.near(lastPlace), me: null })), [lastPlace, load]);
  const byPhone = useCallback(() => load(async () => {
    const p = await whereAmI();
    if (typeof p === "string") return p;
    return { r: await api.nearMe(p.lat, p.lng), me: p };
  }), [load]);
  useEffect(() => {
    if (!ready) return;
    let on = true;
    setData(undefined);
    api.health().then((h) => { if (on) { if (h.live && !h.pretend) setAsk(true); else void byPlace(); } }, (e) => { if (on) setError(e.message); });
    return () => { on = false; turn.current++; };
  }, [ready, byPlace]);
  const title = !data ? "" : me ? "near you" : !data.live && data.stations.length && data.stations.every((s) => s.kmAway === null) ? `matching "${lastPlace}"` : `near ${lastPlace}`;
  return { data, me, error, busy, ask, byPlace, byPhone, title };
}
