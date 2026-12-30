import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Share, View } from "react-native";
import { api } from "../../src/api";
import { Badge } from "../../src/art";
import { ago, duration, isOver, kwh, paiseFor, rupees } from "../../src/logic";
import { useStore } from "../../src/store";
import { TestLabel } from "../../src/TestLabel";
import { Text } from "../../src/Text";
import { color } from "../../src/theme";
import type { Session } from "../../src/types";
import { Body, Button, Card, Facts, Heading, Loading, Problem, Row, Screen, Title } from "../../src/ui";
import { usePoll } from "../../src/usePoll";

const STATE: Record<Session["state"], string> = {
  pending: "Asking the charger to start", checking: "Waiting for the charger to answer", charging: "Charging", stopping: "Stopping",
  billing: "Taking the payment", finished: "Charging complete", failed: "The charge did not start",
};
const WHY: Record<string, string> = { driver: "You stopped it.", limit: "It reached the amount you chose.", charger: "The charger ended it." };

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), router = useRouter(), { vehicle, setBattery } = useStore();
  const { data: x, error, setData, again } = usePoll(useCallback(() => api.session(id), [id]), isOver);
  const [sure, setSure] = useState(false), [problem, setProblem] = useState("");
  const running = x?.state === "charging" || x?.state === "stopping";
  // The charger knows the battery level better than the driver's last guess.
  useEffect(() => { if (running && x.network !== "test" && x.battery != null) setBattery(x.battery); }, [running, x?.battery]);
  const stop = async () => {
    setSure(false); setProblem("");
    try { setData(await api.stopCharge(id)); } catch (e) { setProblem(e instanceof Error ? e.message : "The charge could not be stopped."); }
  };
  if (!x) return <Screen>{error ? <Problem message={error} onRetry={again} /> : <Loading label="Loading" />}</Screen>;
  const old = x.state === "charging" && x.readingAt && Date.now() - Date.parse(x.readingAt) > 30_000;
  const part = x.battery !== null ? x.battery / 100 : Math.min(1, paiseFor(x.wh, x.paisePerKwh, x.gstPercent) / x.holdPaise);
  const head = <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Badge name={x.networkName} /><View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{x.stationName}</Text><Text style={{ fontSize: 14, color: color.ink }}>{x.connectorLabel}. {x.connectorType}, {x.kw} kW</Text></View></View>;
  const troubles = <>{!!error && !isOver(x) && <Problem message={`${error} The charge itself is not affected.`} />}{!!problem && <Problem message={problem} />}</>;

  if (running) return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <Stack.Screen options={{ title: STATE[x.state] }} />
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${Math.round(part * 100)}%`, backgroundColor: color.green }} />
      <Screen clear>
        {x.test && <TestLabel pretend={x.network === "test"} />}
        {head}
        <View style={{ paddingVertical: 18 }}>
          <Text accessibilityLiveRegion="polite" style={{ fontSize: 112, lineHeight: 124, fontWeight: "700", letterSpacing: -7, color: color.ink }}>{Math.round(part * 100)}<Text style={{ fontSize: 40, fontWeight: "700", letterSpacing: 0, color: color.ink }}>%</Text></Text>
          <Text style={{ fontSize: 17, color: color.ink }}>{x.battery !== null ? "battery" : "of the amount you chose. This charger does not report battery level."}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {[[kwh(x.wh), "kWh added"], [(x.watts / 1000).toFixed(1), "kW now"], [rupees(x.totalPaise), "with GST"]].map(([a, b]) => (
            <View key={b} style={{ flex: 1, borderTopWidth: 2, borderTopColor: color.ink, paddingTop: 10 }}><Text style={{ fontSize: 20, fontWeight: "700", color: color.ink }}>{a}</Text><Text style={{ fontSize: 14, color: color.ink }}>{b}</Text></View>
          ))}
        </View>
        {x.network === "test" && x.state === "charging" && <Text style={{ fontSize: 14, color: color.ink }}>The pretend car always starts at 30%, and charges faster than real time.</Text>}
        {old && <Text style={{ fontSize: 14, color: color.ink }}>Last reading {ago(x.readingAt!)}. Waiting for the charging network.</Text>}
        {troubles}
        {x.state === "stopping" ? <Body>Waiting for the final reading.</Body> : sure
          ? <View style={{ backgroundColor: "#fff", borderRadius: 16, padding: 16, gap: 10 }}><Heading>Stop charging now?</Heading><Body>You pay only for the energy delivered.</Body><Button label="Stop charging" onPress={stop} /><Button kind="second" label="Keep charging" onPress={() => setSure(false)} /></View>
          : <Button label="Stop charging" onPress={() => setSure(true)} />}
      </Screen>
    </View>
  );

  const km = vehicle?.batteryKwh ? Math.round((x.wh / 1000 / vehicle.batteryKwh) * vehicle.rangeKm) : null, mins = x.startedAt && x.endedAt ? Math.max(1, Math.round((Date.parse(x.endedAt) - Date.parse(x.startedAt)) / 60_000)) : null;
  const text = [`Allvolt receipt${x.test ? " (test, no money taken)" : ""}`, x.stationName, x.endedAt && new Date(x.endedAt).toLocaleString("en-IN"), `${kwh(x.wh)} kWh at ${rupees(x.paisePerKwh)}: ${rupees(x.energyPaise)}`, `GST ${x.gstPercent}%: ${rupees(x.gstPaise)}`, `Total: ${rupees(x.totalPaise)}`, `Reference: ${x.id}`].filter(Boolean).join("\n");
  return (
    <Screen>
      <Stack.Screen options={{ title: x.state === "finished" ? "Receipt" : "Your charge" }} />
      {x.test && <TestLabel pretend={x.network === "test"} />}
      {isOver(x) ? (
        <View style={{ alignItems: "center", gap: 12, paddingTop: 8 }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", backgroundColor: x.state === "finished" ? color.green : color.cardStrong }}><Ionicons name={x.state === "finished" ? "checkmark" : "close"} size={42} color={color.ink} /></View>
          <Title>{STATE[x.state]}</Title><Body muted>{x.stationName}, {x.networkName}</Body>
        </View>
      ) : <>{head}<Loading label={STATE[x.state]} /></>}
      {troubles}
      {x.state === "failed" && <Card><Body>{x.failure}</Body><Body>You paid nothing. The {rupees(x.holdPaise)} hold was released.</Body></Card>}
      {x.state === "finished" && (
        <>
          <Facts items={[[kwh(x.wh), "kWh added"], ...(mins !== null && x.network !== "test" ? [[duration(mins), "duration"] as [string, string]] : []), ...(km !== null ? [[`+${km} km`, "range, about"] as [string, string]] : [])]} />
          {x.endReason && <Body>{WHY[x.endReason]}</Body>}
          <Card>
            <Row a={`${kwh(x.wh)} kWh at ${rupees(x.paisePerKwh)}`} b={rupees(x.energyPaise)} /><Row a={`GST ${x.gstPercent}%`} b={rupees(x.gstPaise)} /><Row a="Total" b={rupees(x.totalPaise)} strong />
            <Body muted>{rupees(x.holdPaise - x.totalPaise)} of the {rupees(x.holdPaise)} hold was released.</Body>
          </Card>
          <Body muted>{new Date(x.endedAt!).toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short" })}{x.test ? ". Test receipt, not a tax invoice." : ""}</Body>
        </>
      )}
      {isOver(x) && <Button label="Done" onPress={() => router.navigate("/charging")} />}
      {x.state === "finished" && <Button kind="second" icon="share-outline" label="Share receipt" onPress={() => { Share.share({ message: text }).catch(() => setProblem("Sharing is not available on this device.")); }} />}
      {isOver(x) && <Button kind="second" label="Get help with this charge" onPress={() => router.push({ pathname: "/help", params: { session: x.id } })} />}
    </Screen>
  );
}
