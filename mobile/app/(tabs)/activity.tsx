import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useState } from "react";
import { Pressable, Share, View } from "react-native";
import { api } from "../../src/api";
import { Badge } from "../../src/art";
import { BookingCards } from "../../src/BookingCards";
import { co2Kg, kwh, rupees, totals, within } from "../../src/logic";
import { Text } from "../../src/Text";
import { color } from "../../src/theme";
import { Bar, Body, Button, Card, Facts, Heading, Loading, Pill, Problem, Row, Screen } from "../../src/ui";
import { usePoll } from "../../src/usePoll";

export default function Activity() {
  const router = useRouter(), { data, error, again } = usePoll(useCallback(() => api.sessions(), []), undefined, 15_000);
  const [span, setSpan] = useState<"all" | "month" | "three">("all"), list = within(data?.past ?? [], span), t = totals(list), maxM = Math.max(1, ...t.months.map((m) => m.paise)), maxN = Math.max(1, ...t.networks.map((n) => n.wh));
  return (
    <Screen top>
      <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700", textAlign: "center", color: color.ink }}>Charging History</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>{([["all", "All"], ["month", "This Month"], ["three", "Last 3 Months"]] as const).map(([k, label]) => (
        <Pressable key={k} accessibilityRole="button" aria-pressed={span === k} onPress={() => setSpan(k)} style={{ minHeight: 44, borderRadius: 22, borderWidth: span === k ? 2 : 1, borderColor: span === k ? color.green : color.line, backgroundColor: span === k ? color.mint : color.bg, paddingHorizontal: 16, justifyContent: "center" }}><Text style={{ fontSize: 14, fontWeight: "600", color: span === k ? color.greenText : color.ink }}>{label}</Text></Pressable>
      ))}</View>
      <BookingCards />
      {!data && !error && <Loading label="Adding up your charges" />}
      {!!error && <Problem message={error} onRetry={again} />}
      {data && !list.length && <><Body muted>{data.past.length ? "No charges in this time." : "Your charges, spending and receipts appear here after your first charge."}</Body>{!data.past.length && <Button label="Start a charge" onPress={() => router.push("/charging")} />}</>}
      <View>
        {list.map((x) => (
          <Pressable key={x.id} accessibilityRole="button" onPress={() => router.push({ pathname: "/session/[id]", params: { id: x.id } })} style={{ flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: color.line }}>
            <Badge name={x.stationName} size={46} />
            <View style={{ flex: 1, gap: 2 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{x.stationName}</Text><Text style={{ fontSize: 14, color: color.muted }}>{x.connectorLabel}, {x.connectorType}{x.test ? ", test" : ""}</Text><Text style={{ fontSize: 14, color: color.muted }}>{new Date(x.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}</Text></View>
            <View style={{ alignItems: "flex-end", gap: 4 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{rupees(x.totalPaise)}</Text>{x.state === "finished" && <Text style={{ fontSize: 14, color: color.muted }}>{kwh(x.wh)} kWh</Text>}<Pill tone={x.state === "finished" ? "good" : "warn"} text={x.state === "finished" ? "Completed" : "Not started"} /></View>
            <Ionicons name="chevron-forward" size={18} color={color.muted} />
          </Pressable>
        ))}
      </View>
      {t.charges > 0 && (
        <>
          <Facts items={[[kwh(t.wh), "kWh in total"], [rupees(t.paise), "spent"], [String(t.charges), t.charges === 1 ? "charge" : "charges"]]} />
          {data!.past.some((s) => s.test && s.state === "finished") && <Body muted>Includes test charges, where no money was taken.</Body>}
          {data!.past.length >= 50 && <Body muted>Counts your latest 50 charges.</Body>}
          <Card>
            <Heading>Spending by month</Heading>
            <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-end" }}>
              {t.months.map((m, i) => (
                <View key={m.key} accessible accessibilityLabel={`${m.key}: ${rupees(m.paise)}`} style={{ flex: 1, maxWidth: 80, alignItems: "center", gap: 5 }}>
                  <Text style={{ fontSize: 13, color: color.ink }}>₹{Math.round(m.paise / 100).toLocaleString("en-IN")}</Text>
                  <View style={{ width: "100%", height: Math.max(4, (m.paise / maxM) * 92), borderRadius: 7, backgroundColor: i === t.months.length - 1 ? color.green : "#A9DCAB" }} />
                  <Text style={{ fontSize: 14, color: color.muted }}>{new Date(`${m.key}-15T12:00`).toLocaleDateString("en-IN", { month: "short" })}</Text>
                </View>
              ))}
            </View>
          </Card>
          <Button kind="second" icon="share-outline" label="Share this month's summary" onPress={() => {
            const m = t.months.at(-1)!;
            Share.share({ message: `EV ONE, ${new Date(`${m.key}-15T12:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}\n${kwh(m.wh)} kWh, ${rupees(m.paise)}${data!.past.some((s) => s.test) ? "\nIncludes test charges, where no money was taken." : ""}` }).catch(() => {});
          }} />
          <Card><Heading>Energy by network</Heading>{t.networks.map((n) => <View key={n.name} style={{ gap: 5 }}><Row a={n.name} b={`${kwh(n.wh)} kWh`} /><Bar part={n.wh / maxN} /></View>)}</Card>
          <Card><Heading>About {co2Kg(t.wh)} kg CO₂ avoided</Heading><Body muted>Estimate against a petrol car: 6.5 km per kWh, 150 g/km for petrol and 0.71 kg per kWh for grid power.</Body></Card>
        </>
      )}
    </Screen>
  );
}
