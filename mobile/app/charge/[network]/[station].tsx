import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { api } from "../../../src/api";
import { Badge } from "../../../src/art";
import { Bays } from "../../../src/Bays";
import { Level } from "../../../src/Level";
import { chargeMinutes, duration, isAc, kwh, paiseFor, rupees } from "../../../src/logic";
import { useStore } from "../../../src/store";
import { TestLabel } from "../../../src/TestLabel";
import { Text } from "../../../src/Text";
import { color } from "../../../src/theme";
import type { ChargeConnector } from "../../../src/types";
import { Bar, Body, Button, Card, Chip, Facts, Heading, Loading, Problem, Row, Screen, Segments } from "../../../src/ui";
import { usePoll } from "../../../src/usePoll";

const AMOUNTS = [100, 250, 500, 1000], MIN = 5000, MAX = 200_000;
const STATUS = { free: "Free", busy: "In use", broken: "Not working" };

export default function Charge() {
  const { network, station, pick: first } = useLocalSearchParams<{ network: string; station: string; pick?: string }>(), router = useRouter();
  const { vehicle, battery, target, setBattery, setTarget, watching, watch } = useStore();
  const { data, error, again } = usePoll(useCallback(() => api.networks(), []), undefined, 5000);
  const net = data?.networks.find((n) => n.id === network), st = net?.stations.find((s) => s.id === station);
  const [pick, setPick] = useState<string | null>(first ?? null), [rs, setRs] = useState(250), [by, setBy] = useState<"battery" | "amount">("battery");
  const chosen = st?.connectors.find((c) => c.id === pick && c.status === "free"), free = st?.connectors.filter((c) => c.status === "free").length ?? 0;
  const known = !!vehicle?.batteryKwh, way = known ? by : "amount";
  const wh = known ? Math.max(0, (vehicle!.batteryKwh! * 1000 * (target - battery)) / 100) : 0;
  const hold = !chosen ? 0 : way === "battery" ? paiseFor(wh, chosen.paisePerKwh) : rs * 100;
  const minutes = chosen && way === "battery" && target > battery ? chargeMinutes(vehicle!, chosen.kw, isAc(chosen.type), battery, target) : null;
  const trouble = way !== "battery" || !chosen ? "" : target <= battery ? "Your battery is already at or above the target." : hold < MIN ? "This is below the ₹50 minimum. Raise the target, or choose By amount." : hold > MAX ? "This is above the ₹2,000 limit for one charge. Lower the target." : "";
  const key = (c: ChargeConnector) => [network, station, c.id].map(encodeURIComponent).join("/");
  return (
    <Screen>
      <Stack.Screen options={{ title: st?.name ?? "Choose a charger" }} />
      {!data && !error && <Loading label="Checking chargers" />}
      {!!error && <Problem message={error} onRetry={again} />}
      {data && !st && <Problem message="This station is not available right now." />}
      {net && st && (
        <>
          <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Badge name={net.name} size={46} /><View style={{ flex: 1 }}><Heading>{st.name}</Heading><Body muted>{net.name}. {st.address}</Body></View></View>
          {net.test && <TestLabel pretend={net.pretend} />}
          <Bays items={st.connectors.map((c) => ({ key: c.id, kw: c.kw, type: c.type, state: c.status, note: c.inUse?.minutesLeft ? `${c.inUse.minutesLeft} min left` : STATUS[c.status] }))} />
          <Facts items={[[`${Math.max(...st.connectors.map((c) => c.kw))} kW`, "fastest"], [`${free} of ${st.connectors.length}`, "free now"]]} />
          <Heading>Choose a charger</Heading>
          {st.connectors.map((c) => {
            const on = c.id === chosen?.id, off = c.status !== "free", no = vehicle && c.type !== "Other" && !vehicle.connectors.includes(c.type), w = watching.includes(key(c));
            return (
              <View key={c.id} style={{ gap: 8 }}>
                <Pressable accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }} disabled={off} onPress={() => setPick(c.id)}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 2, borderColor: on ? color.ink : color.line, borderRadius: 14, padding: 14, minHeight: 68, backgroundColor: on ? color.green : color.bg, opacity: off ? 0.65 : 1 }}>
                  <View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{c.label}</Text><Text style={{ fontSize: 14, color: color.ink }}>{c.type}, {c.kw} kW. {STATUS[c.status]}{no ? ". Does not fit your car" : ""}</Text></View>
                  <Text style={{ fontSize: 15, fontWeight: "700", color: color.ink }}>{rupees(c.paisePerKwh)}/kWh</Text>
                </Pressable>
                {c.status === "busy" && (
                  <Card>
                    <Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>A car is charging here now</Text>
                    {c.inUse && c.inUse.battery !== null ? (
                      <>
                        <Facts items={[[`${c.inUse.battery}%`, "charged so far"], [c.inUse.minutesLeft !== null ? `${c.inUse.minutesLeft} min` : "–", "left, about"]]} />
                        <Bar part={c.inUse.battery / 100} fill={color.green} height={20} />
                        <Body muted>The driver may take a few minutes to unplug.</Body>
                      </>
                    ) : <Body muted>This network does not share the battery level or time left.</Body>}
                    <Button kind="second" icon={w ? "notifications" : "notifications-outline"} label={w ? "Alert is on. Tap to turn off" : "Tell me when it is free"} onPress={() => watch(key(c), !w)} />
                    {w && <Body muted>Keep the app open to get this alert.</Body>}
                  </Card>
                )}
              </View>
            );
          })}
          {chosen && (
            <>
              <Heading>How much?</Heading>
              {known ? <Segments<"battery" | "amount"> items={[["battery", "By battery"], ["amount", "By amount"]]} value={by} onChange={setBy} /> : vehicle && <Body muted>Add your car's battery size in the garage to choose by battery level.</Body>}
              {way === "battery" ? (
                <Card>
                  <Level label="Battery now" value={battery} min={5} max={100} onChange={setBattery} />
                  <Level label="Charge to" value={target} min={20} max={100} step={5} onChange={setTarget} />
                  {trouble ? <Text accessibilityRole="alert" style={{ color: color.amber, fontWeight: "600", fontSize: 15 }}>{trouble}</Text> : <><Row a={`About ${kwh(wh)} kWh`} b={rupees(hold)} strong /><Body muted>{minutes !== null ? `About ${duration(minutes)}. ` : ""}Price includes 18% GST.</Body></>}
                </Card>
              ) : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{AMOUNTS.map((a) => <Chip key={a} label={`₹${a.toLocaleString("en-IN")}`} on={rs === a} onPress={() => setRs(a)} />)}</View>}
              <Button label="Continue to payment" disabled={!!trouble} onPress={() => router.push({ pathname: "/pay", params: { network, station, connector: chosen.id, hold: String(hold) } })} />
            </>
          )}
        </>
      )}
    </Screen>
  );
}
