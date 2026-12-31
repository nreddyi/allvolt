import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { api, ApiError } from "../src/api";
import { Badge } from "../src/art";
import { isAc, kwh, rupees } from "../src/logic";
import { TestLabel } from "../src/TestLabel";
import { Text } from "../src/Text";
import { color, lift } from "../src/theme";
import { Body, Button, Card, Heading, type IconName, Loading, Problem, Radio, Row, Screen } from "../src/ui";
import { useLoad } from "../src/useLoad";

/** Shown so the screen can be tried. On the test network every choice does the same: nothing is taken. */
const WAYS: [IconName, string, string][] = [["phone-portrait-outline", "UPI", "GPay, PhonePe, Paytm"], ["card-outline", "Credit / Debit Card", ""], ["business-outline", "Net Banking", ""]];

export default function Pay() {
  const p = useLocalSearchParams<{ network: string; station: string; connector: string; hold: string }>(), router = useRouter(), hold = Number(p.hold);
  const { data, error, loading, reload } = useLoad(useCallback(async () => {
    const [n, q] = await Promise.all([api.chargeStation(p.network, p.station), api.quote(p.network, p.station, p.connector, Number(p.hold))]);
    const c = n.station.connectors.find((x) => x.id === p.connector);
    if (!c) throw new Error("This charger is not available right now.");
    return { net: n.network, st: n.station, c, q };
  }, [p.network, p.station, p.connector, p.hold]));
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [signIn, setSignIn] = useState(false), [way, setWay] = useState("UPI"), [more, setMore] = useState(false);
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
      <Button icon="shield-checkmark-outline" label={busy ? "Starting…" : `Pay ${rupees(hold)}${net.test ? " (test)" : ""}`} disabled={busy} onPress={start} />
      <Text style={{ fontSize: 13, textAlign: "center", color: color.muted }}>{net.test ? "Test payment. No money is taken." : "You pay only for the energy delivered."}</Text>
    </>}>
      <View style={{ flexDirection: "row", gap: 14, alignItems: "center", backgroundColor: color.card, borderRadius: 16, padding: 14 }}><Badge name={st.name} size={50} /><View style={{ flex: 1 }}><Text style={{ fontSize: 17, fontWeight: "700", color: color.ink }}>{st.name}</Text><Body muted>{st.address}</Body><Text style={{ fontSize: 14, color: color.ink }}>{c.label}, {isAc(c.type) ? "AC" : "DC Fast"} ({c.kw} kW, {c.type})</Text></View></View>
      {net.test && <TestLabel pretend={net.pretend} />}
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
          <View><Text style={{ fontSize: 15, color: color.ink }}>Amount to Pay</Text><Text style={{ fontSize: 28, lineHeight: 35, fontWeight: "700", color: color.ink }}>{rupees(hold)}</Text></View>
          <Pressable accessibilityRole="button" aria-expanded={more} onPress={() => setMore(!more)} style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 }}><Text style={{ fontSize: 15, fontWeight: "700", color: color.greenText }}>{more ? "Hide Details" : "View Details"}</Text><Ionicons name={more ? "chevron-up" : "chevron-down"} size={17} color={color.greenText} /></Pressable>
        </View>
        {more && <Card><Row a={`Up to ${kwh(q.maxWh)} kWh at ${rupees(c.paisePerKwh)}`} b={rupees(q.energyPaise)} /><Row a={`GST ${q.gstPercent}%`} b={rupees(q.gstPaise)} /><Row a="Held now" b={rupees(hold)} strong /></Card>}
        <Body muted>This is held now. When charging ends you pay only for the energy delivered, and the rest is released.</Body>
      </View>
      <Heading>Pay Using</Heading>
      <View style={{ borderRadius: 16, borderWidth: 1, borderColor: color.line, backgroundColor: color.bg, overflow: "hidden", ...lift }}>
        {WAYS.map(([icon, name, note], i) => (
          <Pressable key={name} accessibilityRole="radio" aria-checked={net.test && way === name} disabled={!net.test} onPress={() => setWay(name)} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 60, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: color.line }}>
            <Ionicons name={icon} size={23} color={color.ink} /><View style={{ flex: 1 }}><Text style={{ fontSize: 16, color: color.ink }}>{name}{note ? ` (${note})` : ""}</Text></View>{net.test ? <Radio on={way === name} /> : <Body muted>Not yet</Body>}
          </Pressable>
        ))}
        {([["wallet-outline", "EV ONE Wallet"], ["pricetag-outline", "Apply Coupon"]] as [IconName, string][]).map(([icon, name]) => <View key={name} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 60, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: color.line, backgroundColor: color.card }}><Ionicons name={icon} size={23} color={color.muted} /><Text style={{ flex: 1, fontSize: 16, color: color.muted }}>{name}</Text><Text style={{ fontSize: 14, color: color.muted }}>Not available yet</Text></View>)}
      </View>
    </Screen>
  );
}
