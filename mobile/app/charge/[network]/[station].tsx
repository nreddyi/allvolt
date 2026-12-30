import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api, ApiError } from "../../../src/api";
import { duration, kwh, rupees } from "../../../src/logic";
import { TestLabel } from "../../../src/TestLabel";
import { color } from "../../../src/theme";
import { Body, Button, Card, Chip, Heading, Loading, Problem, Screen } from "../../../src/ui";
import { useLoad } from "../../../src/useLoad";

const AMOUNTS = [100, 250, 500, 1000];
const STATUS = { free: "Free", busy: "In use", broken: "Not working" };

export default function Charge() {
  const { network, station } = useLocalSearchParams<{ network: string; station: string }>(), router = useRouter();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.networks(), []));
  const net = data?.networks.find((n) => n.id === network), st = net?.stations.find((s) => s.id === station);
  const [pick, setPick] = useState<string | null>(null), [rs, setRs] = useState(250);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const chosen = st?.connectors.find((c) => c.id === pick && c.status === "free");
  // The same id is sent again after a lost answer, so a second tap cannot start a second charge.
  const attempt = useRef<{ for: string; id: string } | null>(null);

  const start = async () => {
    if (!chosen || busy) return;
    const key = `${chosen.id}/${rs}`;
    if (attempt.current?.for !== key) attempt.current = { for: key, id: `${Date.now()}-${Math.random().toString(36).slice(2)}` };
    setBusy(true);
    setProblem("");
    try {
      const s = await api.startCharge({ requestId: attempt.current.id, network, stationId: station, connectorId: chosen.id, holdPaise: rs * 100 });
      attempt.current = null;
      router.replace({ pathname: "/session/[id]", params: { id: s.id } });
    } catch (e) {
      if (e instanceof ApiError && e.code) attempt.current = null;
      setProblem(e instanceof Error ? e.message : "The charge could not be started.");
      if (e instanceof ApiError && e.code === "connector_busy") reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: st?.name ?? "Start a charge" }} />
      {loading && <Loading label="Checking chargers" />}
      {error && <Problem message={error} onRetry={reload} />}
      {data && !st && <Problem message="This station is no longer available." />}
      {net?.test && <TestLabel pretend={net.pretend} />}
      {st && <Heading>Choose a charger</Heading>}
      {st?.connectors.map((c) => {
        const on = c.id === chosen?.id, off = c.status !== "free";
        return (
          <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }} disabled={off} onPress={() => { setPick(c.id); setProblem(""); }}
            style={[s.option, on && { backgroundColor: color.green, borderColor: color.ink }, off && { opacity: 0.55 }]}>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{c.label}</Text>
              <Text style={s.small}>{c.type}, {c.kw} kW. {STATUS[c.status]}</Text>
            </View>
            <Text style={s.name}>{rupees(c.paisePerKwh)}/kWh</Text>
          </Pressable>
        );
      })}
      {chosen && (
        <>
          <Heading>Spend up to</Heading>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {AMOUNTS.map((a) => <Chip key={a} label={`₹${a.toLocaleString("en-IN")}`} on={rs === a} onPress={() => setRs(a)} />)}
          </View>
          <QuoteCard key={`${chosen.id}/${rs}`} args={[network, station, chosen.id, rs * 100]} />
          {!!problem && <Problem message={problem} />}
          <Button label={busy ? "Starting…" : net?.test ? "Start test charge" : `Hold ${rupees(rs * 100)} and start`} disabled={busy} onPress={start} />
        </>
      )}
    </Screen>
  );
}

function QuoteCard({ args }: { args: [string, string, string, number] }) {
  const [n, st, c, hold] = args;
  const { data: q, error, reload } = useLoad(useCallback(() => api.quote(n, st, c, hold), [n, st, c, hold]));
  if (error) return <Problem message={error} onRetry={reload} />;
  return (
    <Card>
      <Body>{q ? `Up to ${kwh(q.maxWh)} kWh, about ${duration(q.minutes)}` : "Working out the price…"}</Body>
      <Body muted>{rupees(hold)} is held first. You pay for the energy delivered plus {q?.gstPercent ?? 18}% GST, never more than this amount. The rest is released.</Body>
    </Card>
  );
}
const s = StyleSheet.create({
  option: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 2, borderColor: color.line, borderRadius: 14, padding: 14, minHeight: 68 },
  name: { fontSize: 16, fontWeight: "700", color: color.ink },
  small: { fontSize: 14, color: color.ink },
});
