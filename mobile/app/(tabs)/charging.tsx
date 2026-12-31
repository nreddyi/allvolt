import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { api } from "../../src/api";
import { Badge, Car } from "../../src/art";
import { BookingCards } from "../../src/BookingCards";
import { kwh, rupees } from "../../src/logic";
import { useStore } from "../../src/store";
import { TestLabel } from "../../src/TestLabel";
import { Text } from "../../src/Text";
import { color } from "../../src/theme";
import { Body, Button, Card, Field, Heading, Loading, Problem, Screen, Title } from "../../src/ui";
import { usePoll } from "../../src/usePoll";

export default function Charging() {
  const router = useRouter(), { battery, vehicle } = useStore();
  const { data, error, again } = usePoll(useCallback(async () => {
    const [n, s] = await Promise.all([api.networks(), api.sessions()]);
    return { ...n, active: s.active };
  }, []), undefined, 5000);
  const [typing, setTyping] = useState(false), [code, setCode] = useState(""), [wrong, setWrong] = useState("");
  const find = () => {
    const want = code.trim().toUpperCase().replace(/\s/g, "");
    for (const n of data?.networks ?? []) for (const s of n.stations) for (const c of s.connectors) {
      if ([`${s.id}-${c.id}`, c.id, c.label].some((x) => x.toUpperCase().replace(/\s/g, "") === want)) return router.push({ pathname: "/charge/[network]/[station]", params: { network: n.id, station: s.id, pick: c.id } });
    }
    setWrong("No charger with that number was found.");
  };
  const a = data?.active;
  return (
    <Screen top>
      <Title>{a ? "Charging now" : "Start a charge"}</Title>
      {!a && <BookingCards />}
      {a ? (
        <View style={s.active}>
          <Text style={{ fontSize: 40, fontWeight: "700", letterSpacing: -2, color: color.ink }}>{a.battery !== null ? `${a.battery}%` : `${kwh(a.wh)} kWh`}</Text>
          <Body>{a.stationName}. {rupees(a.totalPaise)} so far</Body>
          <Button label="Open" onPress={() => router.push({ pathname: "/session/[id]", params: { id: a.id } })} />
        </View>
      ) : <Car level={battery} />}
      {!a && <Body muted>{vehicle ? `${vehicle.name} at ${battery}%. ` : ""}Pick a station on the map, or type the number on the charger.</Body>}
      {!data && !error && <Loading label="Loading" />}
      {!!error && <Problem message={error} onRetry={again} />}
      {!a && data && (typing ? (
        <Card>
          <Field label="Charger number" value={code} onChangeText={(t) => { setCode(t); setWrong(""); }} autoCapitalize="characters" placeholder="T1-1" maxLength={60} onSubmitEditing={find} />
          {!!wrong && <Text accessibilityRole="alert" style={{ color: color.amber, fontWeight: "600" }}>{wrong}</Text>}
          <Button label="Find charger" onPress={find} disabled={!code.trim()} />
        </Card>
      ) : <Button kind="second" icon="keypad-outline" label="Enter charger number" onPress={() => setTyping(true)} />)}
      {!a && <Button icon="location-outline" label="Find a station" onPress={() => router.push("/explore")} />}
      {data && !data.networks.length && <Card><Heading>No networks yet</Heading><Body>Find a charger in Explore and start it with that network's own app.</Body></Card>}
      {data?.networks.map((n) => (
        <View key={n.id} style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Badge name={n.name} size={36} /><View style={{ flex: 1 }}><Heading>{n.name}</Heading></View></View>
          {n.test && <TestLabel pretend={n.pretend} />}
          {!n.available && <Body muted>This network is not answering right now.</Body>}
          {n.available && !n.stations.length && <Body muted>No chargers to show.</Body>}
          {n.stations.map((st) => {
            const free = st.connectors.filter((c) => c.status === "free").length, next = Math.min(...st.connectors.flatMap((c) => c.inUse?.minutesLeft ?? []));
            return (
              <Pressable key={st.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/charge/[network]/[station]", params: { network: n.id, station: st.id } })} style={s.row}>
                <View style={{ width: 62 }}><Text style={{ fontSize: 24, fontWeight: "700", color: color.ink }}>{Math.max(...st.connectors.map((c) => c.kw))}</Text><Text style={{ fontSize: 14, color: color.muted }}>kW</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{st.name}</Text><Body muted>{st.address}</Body>
                  <Text style={{ fontSize: 14, fontWeight: "600", color: free ? color.greenText : color.amber }}>{free ? `${free} of ${st.connectors.length} free` : Number.isFinite(next) ? `All in use, free in about ${next} min` : "All in use"}</Text>
                </View>
                <Text style={{ fontSize: 14, fontWeight: "600", color: color.ink }}>{rupees(Math.min(...st.connectors.map((c) => c.paisePerKwh)))}/kWh</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </Screen>
  );
}
const s = StyleSheet.create({
  active: { backgroundColor: color.mint, borderRadius: 18, padding: 18, gap: 8 },
  row: { flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.line },
  name: { fontSize: 16, fontWeight: "700", color: color.ink },
});
