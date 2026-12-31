import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Share, View } from "react-native";
import { api } from "../../src/api";
import { Badge, Bolt, Ring, Suv } from "../../src/art";
import { ago, duration, isOver, kwh, minutesLeft, paiseFor, rupees } from "../../src/logic";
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
  const head = <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Badge name={x.stationName} /><View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{x.stationName}</Text><Text style={{ fontSize: 14, color: color.ink }}>{x.connectorLabel}. {x.connectorType}, {x.kw} kW</Text></View></View>;
  const troubles = <>{!!error && !isOver(x) && <Problem message={`${error} The charge itself is not affected.`} />}{!!problem && <Problem message={problem} />}</>;

  if (running) {
    const left = minutesLeft(x), ran = x.startedAt ? Math.max(0, Math.floor((Date.now() - Date.parse(x.startedAt)) / 1000)) : 0, two = (n: number) => String(n).padStart(2, "0");
    const big = (value: string, label: string) => <View key={label} style={{ flex: 1, alignItems: "center", gap: 4 }}><Text style={{ fontSize: 14, color: color.muted }}>{label}</Text><Text style={{ fontSize: 19, fontWeight: "700", color: color.ink }}>{value}</Text></View>;
    return (
      <Screen footer={x.state === "charging" ? sure
        ? <><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>Stop charging now?</Text><Body muted>You pay only for the energy delivered.</Body><Button label="Stop charging" onPress={stop} /><Button kind="second" label="Keep charging" onPress={() => setSure(false)} /></>
        : <Button kind="second" icon="stop" label="Stop charging" onPress={() => setSure(true)} /> : undefined}>
        <Stack.Screen options={{ title: x.state === "charging" ? "Charging in Progress" : "Stopping" }} />
        <View style={{ alignSelf: "center", width: 270, height: 262, alignItems: "center" }}>
          <Ring part={part} size={270} />
          <View style={{ alignItems: "center", paddingTop: 44 }}><Bolt size={30} /><Text accessibilityLiveRegion="polite" style={{ fontSize: 48, lineHeight: 58, fontWeight: "700", color: color.ink }}>{Math.round(part * 100)}%</Text><Text style={{ fontSize: 14, color: color.muted }}>{x.battery !== null ? "Battery" : "of your amount"}</Text></View>
          <View style={{ position: "absolute", bottom: 22 }}><Suv width={208} /></View>
        </View>
        <Text style={{ fontSize: 19, fontWeight: "700", textAlign: "center", color: color.ink }}>{x.state === "charging" ? "Charging…" : "Waiting for the final reading"}</Text>
        <View style={{ flexDirection: "row", backgroundColor: color.card, borderRadius: 16, paddingVertical: 14 }}>{big(`${kwh(x.wh)} kWh`, "Energy")}{big(`${(x.watts / 1000).toFixed(1)} kW`, "Power")}{big(`${two(Math.floor(ran / 3600))}:${two(Math.floor(ran / 60) % 60)}:${two(ran % 60)}`, "Duration")}</View>
        <View style={{ flexDirection: "row", backgroundColor: color.card, borderRadius: 16, paddingVertical: 14 }}>{big(rupees(x.totalPaise), "Cost so far")}{big(left === null ? "–" : new Date(Date.now() + left * 60_000).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }).toUpperCase(), "Est. Completion")}</View>
        {troubles}
        {old && <Body muted>Last reading {ago(x.readingAt!)}. Waiting for the charging network.</Body>}
        <Card>{head}</Card>
        {x.test && <TestLabel pretend={x.network === "test"} />}
        {x.network === "test" && x.state === "charging" && <Body muted>The pretend car always starts at 30%, and charges faster than real time.</Body>}
      </Screen>
    );
  }

  const km = vehicle?.batteryKwh ? Math.round((x.wh / 1000 / vehicle.batteryKwh) * vehicle.rangeKm) : null, mins = x.startedAt && x.endedAt ? Math.max(1, Math.round((Date.parse(x.endedAt) - Date.parse(x.startedAt)) / 60_000)) : null;
  const text = [`EV ONE receipt${x.test ? " (test, no money taken)" : ""}`, x.stationName, x.endedAt && new Date(x.endedAt).toLocaleString("en-IN"), `${kwh(x.wh)} kWh at ${rupees(x.paisePerKwh)}: ${rupees(x.energyPaise)}`, `GST ${x.gstPercent}%: ${rupees(x.gstPaise)}`, `Total: ${rupees(x.totalPaise)}`, `Reference: ${x.id}`].filter(Boolean).join("\n");
  return (
    <Screen>
      <Stack.Screen options={{ title: x.state === "finished" ? "Receipt" : "Your charge" }} />
      {x.test && <TestLabel pretend={x.network === "test"} />}
      {isOver(x) ? (
        <View style={{ alignItems: "center", gap: 12, paddingTop: 8 }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, alignItems: "center", justifyContent: "center", backgroundColor: x.state === "finished" ? color.green : color.card }}><Ionicons name={x.state === "finished" ? "checkmark" : "close"} size={42} color={x.state === "finished" ? "#fff" : color.ink} /></View>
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
      {isOver(x) && <Button label="Done" onPress={() => router.dismissTo("/activity")} />}
      {x.state === "finished" && <Button kind="second" icon="share-outline" label="Share receipt" onPress={() => { Share.share({ message: text }).catch(() => setProblem("Sharing is not available on this device.")); }} />}
      {isOver(x) && <Button kind="second" label="Get help with this charge" onPress={() => router.push({ pathname: "/help", params: { session: x.id } })} />}
    </Screen>
  );
}
