import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { api } from "../../../src/api";
import { StationArt } from "../../../src/art";
import { isAc, rupees } from "../../../src/logic";
import { useStore } from "../../../src/store";
import { TestLabel } from "../../../src/TestLabel";
import { Text } from "../../../src/Text";
import { color, lift } from "../../../src/theme";
import type { ChargeConnector } from "../../../src/types";
import { Bar, Body, Button, Card, Facts, Heading, Loading, Pill, Problem, Radio, Screen } from "../../../src/ui";
import { usePoll } from "../../../src/usePoll";

const STATUS = { free: "Available", busy: "In use", broken: "Not working" };

export default function SelectCharger() {
  const { network, station, pick: first } = useLocalSearchParams<{ network: string; station: string; pick?: string }>(), router = useRouter();
  const { vehicle, watching, watch } = useStore();
  const { data, error, again } = usePoll(useCallback(async () => {
    const [r, s] = await Promise.all([api.chargeStation(network, station), api.sessions()]);
    return { ...r, active: s.active };
  }, [network, station]), undefined, 5000);
  const [pick, setPick] = useState<string | null>(first ?? null), st = data?.station, net = data?.network, active = data?.active;
  // A free charger that fits the car is chosen from the start, so the driver can go straight on.
  const open = st?.connectors.filter((c) => c.status === "free") ?? [], good = open.find((c) => !vehicle || vehicle.connectors.includes(c.type)) ?? open[0];
  const at = st?.connectors.find((c) => c.id === (pick ?? good?.id)), key = (c: ChargeConnector) => [network, station, c.id].map(encodeURIComponent).join("/"), alert = !!at && watching.includes(key(at));
  const footer = !net || !st ? undefined : active
    ? <><Body muted>You are already charging at {active.stationName}. Stop that charge to start another.</Body><Button label="Open my charge" onPress={() => router.push({ pathname: "/session/[id]", params: { id: active.id } })} /></>
    : <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      <View style={{ flex: 1 }}><Text style={{ fontSize: 14, color: color.muted }}>{at ? "Price before GST" : "Choose a charger"}</Text>{at && <Text style={{ fontSize: 20, fontWeight: "700", color: color.ink }}>{rupees(at.paisePerKwh)}<Text style={{ fontSize: 14, color: color.muted }}> /kWh</Text></Text>}</View>
      <View style={{ minWidth: 160 }}><Button label={at?.status === "busy" ? "Book for later" : "Continue"} icon="arrow-forward" iconEnd disabled={!at || at.status === "broken" || (at.status === "busy" && !net.test)} onPress={() => at && router.push({ pathname: "/book/[network]/[station]/[connector]", params: { network, station, connector: at.id } })} /></View>
    </View>;
  return (
    <Screen footer={footer}>
      {!data && !error && <Loading label="Checking chargers" />}
      {!!error && <Problem message={error} onRetry={again} />}
      {net && st && (
        <>
          <View style={{ flexDirection: "row", gap: 14, alignItems: "center", backgroundColor: color.card, borderRadius: 16, padding: 12 }}><View style={{ width: 62, height: 62, borderRadius: 12, overflow: "hidden" }}><StationArt /></View><View style={{ flex: 1 }}><Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: "700", color: color.ink }}>{st.name}</Text><Body muted>{st.address}</Body></View></View>
          {net.test && <TestLabel pretend={net.pretend} />}
          <Heading>Available Chargers ({open.length})</Heading>
          <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
            {st.connectors.map((c) => {
              const on = c.id === at?.id;
              return (
                <View key={c.id} style={{ borderRadius: 16, borderWidth: on ? 2 : 1, borderColor: on ? color.green : color.line, backgroundColor: color.bg, ...lift }}>
                  <Pressable accessibilityRole="radio" aria-checked={on} accessibilityLabel={[c.label, `${c.kw} kW`, c.type, `${rupees(c.paisePerKwh)} per kWh`, STATUS[c.status]].join(", ")} onPress={() => setPick(c.id)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 13, minHeight: 78 }}>
                    <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: c.status === "free" ? color.mint : color.card, alignItems: "center", justifyContent: "center" }}><Ionicons name="flash" size={23} color={c.status === "free" ? color.green : color.muted} /></View>
                    <View style={{ flex: 1, gap: 6 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{c.label}</Text><View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}><Pill tone="none" text={isAc(c.type) ? "AC" : "DC Fast"} /><Pill tone="none" text={`${c.kw} kW`} /><Pill tone="none" text={c.type} /></View></View>
                    <View style={{ alignItems: "flex-end", gap: 8 }}><Radio on={on} /><Pill tone={c.status === "free" ? "good" : c.status === "busy" ? "warn" : "none"} text={c.inUse?.minutesLeft ? `${c.inUse.minutesLeft} min left` : STATUS[c.status]} /></View>
                  </Pressable>
                  {on && c.status === "busy" && (
                    <View style={{ padding: 13, paddingTop: 0, gap: 10 }}>
                      <Text style={{ fontSize: 15, fontWeight: "700", color: color.ink }}>A car is charging here now</Text>
                      {c.inUse && c.inUse.battery !== null ? <><Facts items={[[`${c.inUse.battery}%`, "charged so far"], [c.inUse.minutesLeft !== null ? `${c.inUse.minutesLeft} min` : "–", "left, about"]]} /><Bar part={c.inUse.battery / 100} height={12} /></> : <Body muted>The battery level and time left are not shared.</Body>}
                      <Button kind="second" icon={alert ? "notifications" : "notifications-outline"} label={alert ? "Alert is on. Tap to turn off" : "Tell me when it is free"} onPress={() => watch(key(c), !alert)} />
                      {alert && <Body muted>Keep the app open to get this alert.</Body>}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
          {at && vehicle && at.type !== "Other" && !vehicle.connectors.includes(at.type) && <Card><Text style={{ color: color.amber, fontWeight: "600", fontSize: 15 }}>{at.label} does not fit your {vehicle.name}.</Text></Card>}
          {at?.status === "broken" && <Body muted>This charger is not working. Choose another one.</Body>}
        </>
      )}
    </Screen>
  );
}
