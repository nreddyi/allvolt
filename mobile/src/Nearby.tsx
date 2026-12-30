import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { StationBrowser } from "./StationBrowser";
import { useStore } from "./store";
import type { Position, SearchResult } from "./types";
import { Body, Button, Loading, Problem } from "./ui";

/** Stations near the last place searched, or near the phone. Live searches cost money, so those wait for a tap. */
export function Nearby({ compact }: { compact?: boolean }) {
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
  const byPhone = () => load(async () => {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return "Location is turned off for Allvolt. Allow it in your phone's settings, or search by place name.";
    const at = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null);
    if (!at) return "Your location could not be found. Search by place name instead.";
    const p = { lat: at.coords.latitude, lng: at.coords.longitude };
    return { r: await api.nearMe(p.lat, p.lng), me: p };
  });
  useEffect(() => {
    if (!ready) return;
    let on = true;
    setData(undefined);
    api.health().then((h) => { if (on) { if (h.live) setAsk(true); else void byPlace(); } }, (e) => { if (on) setError(e.message); });
    return () => { on = false; turn.current++; };
  }, [ready, byPlace]);
  return (
    <>
      <Button kind="second" icon="locate" label={busy ? "Searching…" : "Use my location"} disabled={busy} onPress={byPhone} />
      {ask && !data && <Button label={`Show live stations near ${lastPlace}`} onPress={byPlace} />}
      {!!error && <Problem message={error} onRetry={byPlace} />}
      {busy && !data && <Loading label="Finding chargers" />}
      {data && <StationBrowser key={`${lastPlace}${me?.lat}`} data={data} me={me} title={me ? "near you" : `near ${lastPlace}`} start="map" limit={compact ? 5 : 20} compact={compact} />}
      {!data && !busy && !error && !ask && <Body muted>Loading…</Body>}
    </>
  );
}
