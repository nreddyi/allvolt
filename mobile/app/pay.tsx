import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { api, ApiError } from "../src/api";
import { Badge } from "../src/art";
import { kwh, rupees } from "../src/logic";
import { TestLabel } from "../src/TestLabel";
import { Text } from "../src/Text";
import { color } from "../src/theme";
import { Body, Button, Card, Heading, type IconName, Loading, Problem, Row, Screen } from "../src/ui";
import { useLoad } from "../src/useLoad";

const LATER: [IconName, string][] = [["phone-portrait-outline", "UPI"], ["card-outline", "Credit or debit card"], ["business-outline", "Net banking"]];

export default function Pay() {
  const p = useLocalSearchParams<{ network: string; station: string; connector: string; hold: string }>(), router = useRouter(), hold = Number(p.hold);
  const { data, error, loading, reload } = useLoad(useCallback(async () => {
    const [n, q] = await Promise.all([api.networks(), api.quote(p.network, p.station, p.connector, Number(p.hold))]);
    const net = n.networks.find((x) => x.id === p.network), st = net?.stations.find((x) => x.id === p.station), c = st?.connectors.find((x) => x.id === p.connector);
    if (!net || !st || !c) throw new Error("This charger is not available right now.");
    return { net, st, c, q };
  }, [p.network, p.station, p.connector, p.hold]));
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [signIn, setSignIn] = useState(false);
  // The same id is sent again after a lost answer, so a second tap cannot start a second charge.
  const attempt = useRef<string | null>(null);
  const start = async () => {
    if (busy) return;
    attempt.current ??= `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setBusy(true); setProblem(""); setSignIn(false);
    try {
      const s = await api.startCharge({ requestId: attempt.current, network: p.network, stationId: p.station, connectorId: p.connector, holdPaise: hold });
      router.dismissAll();
      router.push({ pathname: "/session/[id]", params: { id: s.id } });
    } catch (e) {
      if (e instanceof ApiError && e.code) attempt.current = null;
      if (e instanceof ApiError && e.code === "sign_in") setSignIn(true);
      setProblem(e instanceof Error ? e.message : "The charge could not be started.");
      setBusy(false);
    }
  };
  if (!data) return <Screen>{loading ? <Loading label="Working out the price" /> : <Problem message={error ?? ""} onRetry={reload} />}</Screen>;
  const { net, st, c, q } = data;
  return (
    <Screen footer={<>
      {!!problem && <Problem message={problem} />}
      {signIn && <Button kind="second" label="Sign in" onPress={() => router.push("/signin")} />}
      <Button label={busy ? "Starting…" : net.test ? "Start test charge" : `Hold ${rupees(hold)} and start`} disabled={busy} onPress={start} />
    </>}>
      {net.test && <TestLabel pretend={net.pretend} />}
      <Card>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Badge name={net.name} /><View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{st.name}</Text><Body muted>{c.label}. {c.type}, {c.kw} kW</Body></View></View>
        <Row a={`Up to ${kwh(q.maxWh)} kWh at ${rupees(c.paisePerKwh)}`} b={rupees(q.energyPaise)} />
        <Row a={`GST ${q.gstPercent}%`} b={rupees(q.gstPaise)} />
        <Row a="Most you can pay" b={rupees(q.totalPaise)} strong />
      </Card>
      <Heading>Pay with</Heading>
      <View style={{ gap: 9 }}>
        {net.test && <Method icon="flask-outline" name="Test payment" note="No money is taken" on />}
        {LATER.map(([icon, name]) => <Method key={name} icon={icon} name={name} note="Not connected yet" />)}
      </View>
      <Body muted>{rupees(hold)} is held now. When charging ends you pay only for the energy delivered, and the rest is released.</Body>
    </Screen>
  );
}
const Method = ({ icon, name, note, on }: { icon: IconName; name: string; note: string; on?: boolean }) => (
  <View accessible accessibilityState={{ selected: !!on, disabled: !on }} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 66, borderRadius: 14, paddingHorizontal: 14, borderWidth: 2, borderColor: on ? color.ink : color.card, backgroundColor: on ? color.green : color.card, opacity: on ? 1 : 0.65 }}>
    <Ionicons name={icon} size={22} color={color.ink} /><View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "600", color: color.ink }}>{name}</Text><Text style={{ fontSize: 14, color: color.ink }}>{note}</Text></View>{on && <Ionicons name="checkmark" size={22} color={color.ink} />}
  </View>
);
