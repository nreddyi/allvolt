import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "../../src/api";
import { ago, isOver, kwh, rupees } from "../../src/logic";
import { TestLabel } from "../../src/TestLabel";
import { color } from "../../src/theme";
import type { Session } from "../../src/types";
import { Body, Button, Card, Heading, Loading, Problem, Screen, Title } from "../../src/ui";
import { usePoll } from "../../src/usePoll";

const STATE: Record<Session["state"], string> = {
  pending: "Asking the charger to start", checking: "The charger has not answered yet. Checking what happened.", charging: "Charging",
  stopping: "Stopping. Waiting for the final reading.", billing: "Charging has ended. Taking the payment.", finished: "Charging complete", failed: "The charge did not start",
};
const WHY: Record<string, string> = { driver: "You stopped it.", limit: "It reached your spending limit.", charger: "The charger ended it." };

export default function SessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), router = useRouter();
  const { data: x, error, setData, again } = usePoll(useCallback(() => api.session(id), [id]), isOver);
  const [sure, setSure] = useState(false), [problem, setProblem] = useState("");
  const stop = async () => {
    setSure(false);
    setProblem("");
    try { setData(await api.stopCharge(id)); } catch (e) { setProblem(e instanceof Error ? e.message : "The charge could not be stopped."); }
  };
  if (!x) return <Screen>{error ? <Problem message={error} onRetry={again} /> : <Loading label="Loading" />}</Screen>;
  const old = x.state === "charging" && x.readingAt && Date.now() - Date.parse(x.readingAt) > 30_000;
  return (
    <Screen>
      <Stack.Screen options={{ title: x.state === "finished" ? "Receipt" : "Your charge" }} />
      {x.test && <TestLabel pretend={x.network === "test"} />}
      <Title>{STATE[x.state]}</Title>
      <Body muted>{x.stationName}, {x.connectorLabel}. {x.connectorType}, {x.kw} kW</Body>
      {!!error && !isOver(x) && <Problem message={`${error} The charge itself is not affected.`} />}
      {x.state === "failed" && <Card><Body>{x.failure}</Body><Body>You paid nothing. The {rupees(x.holdPaise)} hold was released.</Body></Card>}

      {(x.state === "charging" || x.state === "stopping") && (
        <View style={s.live}>
          {x.battery !== null && <View style={[s.fill, { height: `${x.battery}%` }]} />}
          <View>
          <Text accessibilityLiveRegion="polite" style={s.big}>{x.battery !== null ? `${x.battery}%` : kwh(x.wh)}</Text>
          <Text style={s.unit}>{x.battery !== null ? "battery" : "kWh added. This charger does not report battery level."}</Text>
          </View>
          <View style={{ flexDirection: "row", gap: 20 }}>
            {[[kwh(x.wh), "kWh added"], [(x.watts / 1000).toFixed(1), "kW now"], [rupees(x.totalPaise), "so far, with GST"]].map(([a, b]) => (
              <View key={b} style={{ flex: 1 }}><Text style={s.fact}>{a}</Text><Text style={s.unit}>{b}</Text></View>
            ))}
          </View>
        </View>
      )}
      {old && <Body muted>Last reading {ago(x.readingAt!)}. Waiting for the charging network.</Body>}
      {x.network === "test" && x.state === "charging" && <Body muted>Test charging runs faster than real time.</Body>}
      {!!problem && <Problem message={problem} />}
      {x.state === "charging" && (sure
        ? <Card><Heading>Stop charging now?</Heading><Body>You pay only for the energy delivered.</Body><Button label="Stop charging" onPress={stop} /><Button kind="second" label="Keep charging" onPress={() => setSure(false)} /></Card>
        : <Button kind="danger" label="Stop charging" onPress={() => setSure(true)} />)}

      {x.state === "finished" && (
        <>
          {x.endReason && <Body>{WHY[x.endReason]}</Body>}
          <Card>
            <Line a={`${kwh(x.wh)} kWh at ${rupees(x.paisePerKwh)}`} b={rupees(x.energyPaise)} />
            <Line a={`GST ${x.gstPercent}%`} b={rupees(x.gstPaise)} />
            <Line a="Total" b={rupees(x.totalPaise)} strong />
            <Body muted>{rupees(x.holdPaise - x.totalPaise)} of the {rupees(x.holdPaise)} hold was released.</Body>
          </Card>
          <Body muted>{new Date(x.endedAt!).toLocaleString("en-IN", { dateStyle: "long", timeStyle: "short" })}{x.test ? ". Test receipt, not a tax invoice." : ""}</Body>
        </>
      )}
      {isOver(x) && <Button kind="second" label="Get help with this charge" onPress={() => router.push({ pathname: "/help", params: { session: x.id } })} />}
      {isOver(x) && <Button label="Done" onPress={() => router.navigate("/charging")} />}
    </Screen>
  );
}
const Line = ({ a, b, strong }: { a: string; b: string; strong?: boolean }) => (
  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
    <Text style={[s.line, strong && s.fact]}>{a}</Text><Text style={[s.line, { fontWeight: "700" }, strong && s.fact]}>{b}</Text>
  </View>
);
const s = StyleSheet.create({
  live: { borderWidth: 2, borderColor: color.ink, borderRadius: 20, padding: 18, gap: 6, overflow: "hidden", minHeight: 300, justifyContent: "space-between" },
  fill: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: color.green },
  big: { fontSize: 88, lineHeight: 96, fontWeight: "800", letterSpacing: -4, color: color.ink },
  unit: { fontSize: 14, color: color.ink },
  fact: { fontSize: 20, fontWeight: "800", color: color.ink },
  line: { fontSize: 16, color: color.ink },
});
