import { useRouter } from "expo-router";
import { useCallback } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../src/api";
import { kwh, rupees } from "../../src/logic";
import { TestLabel } from "../../src/TestLabel";
import { color } from "../../src/theme";
import type { Session } from "../../src/types";
import { Body, Button, Card, Heading, Loading, Problem, Screen, Title } from "../../src/ui";
import { usePoll } from "../../src/usePoll";

export default function Charging() {
  const router = useRouter();
  const { data, error, again } = usePoll(useCallback(async () => {
    const [n, s] = await Promise.all([api.networks(), api.sessions()]);
    return { ...n, ...s };
  }, []), undefined, 5000);
  const open = (s: Session) => router.push({ pathname: "/session/[id]", params: { id: s.id } });
  return (
    <Screen top>
      <Title>Charging</Title>
      {!data && !error && <Loading label="Loading" />}
      {!!error && <Problem message={error} onRetry={again} />}
      {data?.active && (
        <View style={s.active}>
          <Heading>Charge in progress</Heading>
          <Body>{data.active.stationName}, {kwh(data.active.wh)} kWh, {rupees(data.active.totalPaise)}</Body>
          <Button label="Open" onPress={() => open(data.active!)} />
        </View>
      )}
      {data && !data.networks.length && <Card><Heading>Not available yet</Heading><Body>No charging network is connected. Find a charger here and start it with that network's own app.</Body></Card>}
      {data?.networks.map((n) => (
        <View key={n.id} style={{ gap: 12 }}>
          <Heading>{n.name}</Heading>
          {n.test && <TestLabel pretend={n.pretend} />}
          {!n.available && <Body muted>This network is not answering right now.</Body>}
          {n.available && !n.stations.length && <Body muted>No chargers to show.</Body>}
          {n.stations.map((st) => {
            const free = st.connectors.filter((c) => c.status === "free").length;
            return (
              <Pressable key={st.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/charge/[network]/[station]", params: { network: n.id, station: st.id } })} style={s.row}>
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{st.name}</Text>
                  <Body muted>{st.address}</Body>
                </View>
                <Text style={[s.name, { color: free ? color.greenText : color.amber }]}>{free} of {st.connectors.length} free</Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      {!!data?.past.length && <><Heading>Past charges</Heading><Button kind="second" label="See totals" onPress={() => router.push("/activity")} /></>}
      {data?.past.map((x) => (
        <Pressable key={x.id} accessibilityRole="button" onPress={() => open(x)} style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.name}>{x.stationName}</Text>
            <Body muted>{new Date(x.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}{x.test ? ", test" : ""}</Body>
          </View>
          <Text style={s.name}>{x.state === "failed" ? "Did not start" : rupees(x.totalPaise)}</Text>
        </Pressable>
      ))}
    </Screen>
  );
}
const s = StyleSheet.create({
  active: { backgroundColor: color.green, borderRadius: 16, padding: 16, gap: 10 },
  row: { flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: color.line },
  name: { fontSize: 16, fontWeight: "700", color: color.ink },
});
