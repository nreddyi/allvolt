import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { api } from "../src/api";
import { Ends } from "../src/Ends";
import { Level } from "../src/Level";
import { duration, planStops, RESERVE, topKw } from "../src/logic";
import { StationBrowser } from "../src/StationBrowser";
import { StationMap } from "../src/StationMap";
import { PretendMaps } from "../src/TestLabel";
import { useStore } from "../src/store";
import { Text } from "../src/Text";
import { color } from "../src/theme";
import type { SearchResult, Station, Vehicle } from "../src/types";
import { Body, Button, Card, Facts, Loading, Problem, Screen, Segments } from "../src/ui";
import { useLoad } from "../src/useLoad";
import { MY_LOCATION, whereAmI } from "../src/whereAmI";

export default function Trip() {
  const p = useLocalSearchParams<{ from: string; to: string; fromName?: string }>(), router = useRouter(), { vehicle, battery, setBattery } = useStore();
  const [from, setFrom] = useState(p.fromName ?? p.from ?? "Hyderabad"), [to, setTo] = useState(p.to ?? ""), [tab, setTab] = useState<"all" | "stops">("all");
  const [asked, setAsked] = useState(""), [finding, setFinding] = useState(false), ready = !!p.from && !!p.to;
  const { data, error, loading, reload } = useLoad(useCallback(async () => (p.from && p.to ? api.between(p.from, p.to) : null), [p.from, p.to]));
  const startHere = async () => {
    setFinding(true); setAsked("");
    const at = await whereAmI();
    setFinding(false);
    if (typeof at === "string") return setAsked(at);
    setFrom(MY_LOCATION);
    setHere(`${at.lat.toFixed(5)},${at.lng.toFixed(5)}`);
  };
  const [here, setHere] = useState(p.fromName ? p.from ?? "" : ""), name = p.fromName ?? p.from ?? "", code = (t: string) => (t.trim() === MY_LOCATION && here ? here : t.trim()), changed = code(from) !== p.from || code(to) !== p.to;
  const go = () => {
    if (from.trim().length < 2 || to.trim().length < 2) return setAsked("Enter where you start and where you are going.");
    if (from.trim().toLowerCase() === to.trim().toLowerCase()) return setAsked("Choose two different places.");
    setAsked("");
    router.setParams({ from: code(from), to: code(to), fromName: from.trim() === MY_LOCATION ? MY_LOCATION : undefined });
  };
  return (
    <Screen>
      <View style={{ borderWidth: 1, borderColor: color.line, borderRadius: 18 }}><Ends from={from} to={to} onFrom={setFrom} onTo={setTo} onGo={go} /></View>
      <Button kind="second" icon="locate" label={finding ? "Finding you…" : "Start from my location"} disabled={finding} onPress={startHere} />
      {!!asked && <Problem message={asked} />}
      {(changed || !ready) && <Button label={ready ? "Search again" : "Find chargers on the way"} onPress={go} />}
      {vehicle ? <Card><Level label="Battery when you leave" value={battery} min={5} max={100} onChange={setBattery} /></Card>
        : <Card><Body>Add your car to see your battery on arrival and where to stop.</Body><Button kind="second" label="Add a vehicle" onPress={() => router.push("/vehicle")} /></Card>}
      {loading && <Loading label="Finding chargers on the way" />}
      {error && <Problem message={error} onRetry={reload} />}
      {data && (
        <>
          <Facts items={[[`${Math.round(data.distanceKm ?? 0)} km`, data.driveMinutes ? `${duration(data.driveMinutes)} driving` : "rough distance"], [String(data.stations.length), "stations on the way"]]} />
          <Segments<"all" | "stops"> items={[["all", "All chargers"], ["stops", "Suggested stops"]]} value={tab} onChange={setTab} />
          {tab === "all" ? <StationBrowser key={`${p.from}/${p.to}`} data={data} title="on the way" start="map" /> : vehicle ? <Stops data={data} vehicle={vehicle} battery={battery} from={name} to={p.to} /> : <Body muted>Suggested stops need your car's range and connectors.</Body>}
        </>
      )}
    </Screen>
  );
}

function Stops({ data, vehicle, battery, from, to }: { data: SearchResult; vehicle: Vehicle; battery: number; from: string; to: string }) {
  const router = useRouter(), plan = planStops(data.stations, data.distanceKm ?? 0, vehicle, battery), open = (s: Station) => router.push({ pathname: "/station/[source]/[id]", params: { source: s.source, id: s.id } });
  const step = (key: string, on: boolean, body: React.ReactNode) => (
    <View key={key} style={{ flexDirection: "row", gap: 14 }}>
      <View style={{ alignItems: "center", width: 18 }}><View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: on ? color.green : color.muted, borderWidth: on ? 3 : 0, borderColor: color.greenDark }} /><View style={{ flex: 1, width: 4, backgroundColor: color.line }} /></View>
      <View style={{ flex: 1, paddingBottom: 18 }}>{body}</View>
    </View>
  );
  if (plan.arrive === null) return <Card><Text style={{ color: color.amber, fontWeight: "700", fontSize: 16 }}>No safe plan from {battery}%</Text><Body>{plan.stops.length ? `After ${plan.stops.at(-1)!.station.name}, the next listed charger that fits your car is too far.` : `No listed fast charger that fits your car can be reached with ${RESERVE}% to spare.`} Charge more before you leave, or look for chargers missing from this list.</Body></Card>;
  const minutes = plan.stops.every((s) => s.minutes !== null) ? plan.stops.reduce((n, s) => n + s.minutes!, 0) : null;
  return (
    <>
      {data.pretend && <PretendMaps />}
      {data.ends && <StationMap pretend={data.pretend} stations={plan.stops.map((s) => s.station)} stops={plan.stops.map((s) => s.station)} ends={data.ends} height={260} onPress={open} />}
      <Facts items={[[String(plan.stops.length), plan.stops.length === 1 ? "stop" : "stops"], [minutes === null ? "–" : duration(minutes), minutes === null ? "add battery size to see time" : "charging"], [`${plan.arrive}%`, "on arrival"]]} />
      <View>
        {step("start", false, <Body>Leave {from} with {battery}%</Body>)}
        {plan.stops.map((s) => step(s.station.id, true, (
          <Pressable accessibilityRole="button" onPress={() => open(s.station)} style={{ backgroundColor: color.card, borderRadius: 14, padding: 14, gap: 4 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{s.station.name}</Text>
            <Body muted>After about {Math.round(s.km)} km. {s.station.operator ? `${s.station.operator}, ` : ""}{topKw(s.station)} kW</Body>
            <Text style={{ fontSize: 15, fontWeight: "600", color: color.greenText }}>Charge from {s.arrive}% to {s.leave}%{s.minutes !== null ? `, about ${duration(s.minutes)}` : ""}</Text>
          </Pressable>
        )))}
        {step("end", false, <Body>Arrive in {to} with about {plan.arrive}%</Body>)}
      </View>
      <Body muted>Keeps {RESERVE}% in reserve. Check that each charger is working before you rely on it, and have a second one in mind.</Body>
    </>
  );
}
