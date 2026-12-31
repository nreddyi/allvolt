import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Badge, BannerArt, Brand } from "../../src/art";
import { BookingCards } from "../../src/BookingCards";
import { bestMatch, comparePrices } from "../../src/logic";
import { useStore } from "../../src/store";
import { PretendMaps } from "../../src/TestLabel";
import { Text } from "../../src/Text";
import { color, lift } from "../../src/theme";
import type { Station } from "../../src/types";
import { Body, Button, Card, Credit, Heading, IconButton, type IconName, Loading, Problem, Screen, StationRow } from "../../src/ui";
import { useNearby } from "../../src/useNearby";
import { useNotices } from "../../src/useNotices";

const Link = ({ label, onPress }: { label: string; onPress(): void }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ color: color.greenText, fontWeight: "700", fontSize: 14 }}>{label}</Text></Pressable>
);

export default function Home() {
  const router = useRouter(), top = useSafeAreaInsets().top, { name, vehicle, battery, lastPlace } = useStore(), { unread } = useNotices(), near = useNearby();
  const list = near.data?.stations ?? [], best = bestMatch(list, vehicle), few = [...(best ? [best] : []), ...list.filter((s) => s !== best)].slice(0, 3), prices = comparePrices(list);
  const nets = [...list.reduce((m, s) => (s.operator ? m.set(s.operator, (m.get(s.operator) ?? 0) + 1) : m), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const quick: [IconName, string, () => void][] = [
    ["search-outline", "Find Stations", () => router.push("/explore")], ["calendar-outline", "Book Slot", () => router.push({ pathname: "/explore", params: { free: "1" } })],
    ["flash-outline", "Start Charging", () => router.push("/charging")], ["map-outline", "Trip Planner", () => router.push("/trip")],
  ];
  const open = (s: Station) => router.push({ pathname: "/station/[source]/[id]", params: { source: s.source, id: s.id, ...(s.kmAway !== null && { away: String(s.kmAway) }) } });
  return (
    <Screen>
      <View style={{ paddingTop: top, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Brand size={27} /><IconButton icon="notifications-outline" bg={color.bg} label={unread ? "Notifications, new" : "Notifications"} dot={unread} onPress={() => router.push("/notifications")} /></View>
      <View><Text accessibilityRole="header" style={{ fontSize: 23, lineHeight: 30, fontWeight: "700", color: color.ink }}>Hello{name ? `, ${name}` : ""} 👋</Text><Body muted>Find, book and charge at multiple networks</Body></View>
      <Pressable accessibilityRole="search" accessibilityLabel="Search charging station, city or area" onPress={() => router.push({ pathname: "/explore", params: { search: "1" } })} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: color.line, backgroundColor: color.bg, paddingHorizontal: 14, ...lift }}>
        <Ionicons name="search" size={20} color={color.muted} /><Text numberOfLines={1} style={{ flex: 1, fontSize: 15, color: color.muted }}>Search charging station, city or area</Text>
      </Pressable>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {quick.map(([icon, label, go]) => (
          <Pressable key={label} accessibilityRole="button" onPress={go} style={({ pressed }) => ({ flex: 1, minHeight: 98, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 4, borderRadius: 16, backgroundColor: pressed ? color.cardStrong : color.card })}>
            <Ionicons name={icon} size={26} color={color.green} /><Text style={{ fontSize: 13, lineHeight: 17, fontWeight: "600", textAlign: "center", color: color.ink }}>{label.replace(" ", "\n")}</Text>
          </Pressable>
        ))}
      </View>
      <BookingCards />
      <Pressable accessibilityRole="button" onPress={() => router.push("/explore")} style={{ minHeight: 138, borderRadius: 18, overflow: "hidden", justifyContent: "center", padding: 18, backgroundColor: color.greenDark }}>
        <BannerArt />
        <View style={{ width: "64%", gap: 8 }}><Text style={{ fontSize: 21, lineHeight: 26, fontWeight: "700", color: "#fff" }}>One App.{"\n"}Multiple Networks.</Text><Text style={{ fontSize: 14, lineHeight: 19, color: "#fff" }}>{nets.length > 1 ? `Find ${nets.slice(0, 3).join(", ")} and more.` : "Find chargers from many companies in one place."}</Text></View>
      </Pressable>
      {near.ask && !near.data && <Button label={`Show live stations near ${lastPlace}`} onPress={near.byPlace} />}
      {near.busy && !near.data && <Loading label="Finding chargers" />}
      {!!near.error && <Problem message={near.error} onRetry={near.byPlace} />}
      {near.data?.pretend && <PretendMaps />}
      {nets.length > 0 && (
        <View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Heading>Networks {near.title}</Heading><Link label="View All ›" onPress={() => router.push("/explore")} /></View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {nets.slice(0, 4).map((n) => (
              <Pressable key={n} accessibilityRole="button" onPress={() => router.push({ pathname: "/explore", params: { network: n } })} style={{ flex: 1, maxWidth: 110, alignItems: "center", gap: 8, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 14, borderWidth: 1, borderColor: color.line, backgroundColor: color.bg, ...lift }}>
                <Badge name={n} size={40} /><Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 17, fontWeight: "600", textAlign: "center", color: color.ink }}>{n}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      {prices.length > 1 && (
        <Pressable accessibilityRole="button" onPress={() => router.push("/compare")} style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 16, backgroundColor: color.mint }}>
          <Ionicons name="pricetags-outline" size={26} color={color.green} /><View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>Compare prices</Text><Text style={{ fontSize: 14, color: color.ink }}>From ₹{prices[0]!.rate} /kWh {near.title}</Text></View><Ionicons name="chevron-forward" size={20} color={color.greenText} />
        </Pressable>
      )}
      {few.length > 0 && (
        <View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Heading>Chargers {near.title}</Heading><Link label="Open map ›" onPress={() => router.push("/explore")} /></View>
          {few.map((s) => <StationRow key={s.id} best={s === best} station={s} vehicle={vehicle} battery={battery} onPress={() => open(s)} />)}
        </View>
      )}
      {near.data && <Credit info={near.data} />}
      {!vehicle && <Card><Body>Add your car to see which chargers fit it and which you can reach.</Body><Button kind="second" label="Add a vehicle" onPress={() => router.push("/vehicle")} /></Card>}
    </Screen>
  );
}
