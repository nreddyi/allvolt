import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Badge } from "../src/art";
import { applyFilters, comparePrices, kwText } from "../src/logic";
import { useStore } from "../src/store";
import { PretendMaps } from "../src/TestLabel";
import { Text } from "../src/Text";
import { color, lift } from "../src/theme";
import { Body, Button, Credit, Loading, Pill, Problem, Rating, Screen, Segments } from "../src/ui";
import { useNearby } from "../src/useNearby";

export default function Compare() {
  const router = useRouter(), near = useNearby(), { lastPlace } = useStore(), [kind, setKind] = useState<"all" | "dc" | "ac">("all");
  const list = comparePrices(applyFilters(near.data?.stations ?? [], kind === "all" ? [] : [kind], null)), [a, b] = list, gapRs = a && b ? Math.round((b.rate - a.rate) * 100) / 100 : 0;
  return (
    <Screen>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: color.card, borderRadius: 16, padding: 14 }}>
        <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: color.mint, alignItems: "center", justifyContent: "center" }}><Ionicons name="location" size={24} color={color.green} /></View>
        <View style={{ flex: 1 }}><Text style={{ fontSize: 17, fontWeight: "700", color: color.ink }}>{near.me ? "Near you" : lastPlace}</Text><Body muted>Cheapest station of each network</Body></View>
      </View>
      {near.data?.pretend && <PretendMaps />}
      <Segments<"all" | "dc" | "ac"> items={[["all", "All"], ["dc", "DC fast"], ["ac", "AC"]]} value={kind} onChange={setKind} />
      {near.busy && <Loading label="Comparing prices" />}
      {near.ask && !near.data && <Button label={`Show live stations near ${lastPlace}`} onPress={near.byPlace} />}
      {!!near.error && <Problem message={near.error} onRetry={near.byPlace} />}
      {near.data && !list.length && <Body muted>No station here has a clear price. Try another place on the map.</Body>}
      {list.map(({ station: s, rate }, i) => (
        <Pressable key={s.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/station/[source]/[id]", params: { source: s.source, id: s.id, ...(s.kmAway !== null && { away: String(s.kmAway) }) } })}
          style={{ flexDirection: "row", gap: 14, alignItems: "center", borderRadius: 16, padding: 14, backgroundColor: color.bg, borderWidth: i ? 1 : 2, borderColor: i ? color.line : color.green, ...lift }}>
          <Badge name={s.operator ?? s.name} size={50} />
          <View style={{ flex: 1, gap: 6 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{s.operator ?? s.name}</Text><Body muted>{s.operator ? s.name : ""}{s.kmAway !== null ? `${s.operator ? ", " : ""}${s.kmAway} km` : ""}</Body>{kwText(s) && <Pill tone="none" text={kwText(s)!} />}</View>
          <View style={{ alignItems: "flex-end", gap: 8 }}><Text style={{ fontSize: 17, fontWeight: "700", color: color.ink }}>₹{rate}<Text style={{ fontSize: 13, color: color.muted }}> /kWh</Text></Text><Rating station={s} /></View>
        </Pressable>
      ))}
      {a && b && gapRs > 0 && (
        <View style={{ flexDirection: "row", gap: 14, alignItems: "center", backgroundColor: color.mint, borderRadius: 16, padding: 16 }}>
          <Ionicons name="trophy" size={34} color="#C98A00" /><View style={{ flex: 1, gap: 2 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>Best Value</Text><Text style={{ fontSize: 14, lineHeight: 20, color: color.ink }}>{a.station.operator ?? a.station.name} is ₹{gapRs}/kWh cheaper than the next one (about {Math.round((gapRs / b.rate) * 1000) / 10}% less)</Text></View>
        </View>
      )}
      {list.length > 0 && <Body muted>Prices are before GST. {near.data!.pretend ? "" : "They were reported by users and may be out of date, so check the charger before you start."}</Body>}
      {near.data && <Credit info={near.data} />}
    </Screen>
  );
}
