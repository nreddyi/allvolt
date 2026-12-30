import { useCallback } from "react";
import { Text, View } from "react-native";
import { api } from "../src/api";
import { kwh, rupees, totals } from "../src/logic";
import { color } from "../src/theme";
import { Body, Card, Heading, Loading, Problem, Screen } from "../src/ui";
import { useLoad } from "../src/useLoad";

export default function Activity() {
  const { data, error, loading, reload } = useLoad(useCallback(() => api.sessions(), []));
  if (loading) return <Screen><Loading label="Adding up your charges" /></Screen>;
  if (!data) return <Screen><Problem message={error ?? ""} onRetry={reload} /></Screen>;
  const t = totals(data.past), maxM = Math.max(1, ...t.months.map((m) => m.paise)), maxN = Math.max(1, ...t.networks.map((n) => n.wh));
  if (!t.charges) return <Screen><Body muted>Your totals appear here after your first charge.</Body></Screen>;
  const bar = (part: number, label: string, value: string) => (
    <View key={label} style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}><Body>{label}</Body><Body>{value}</Body></View>
      <View style={{ height: 12, borderRadius: 6, backgroundColor: color.cardStrong }}><View style={{ height: 12, borderRadius: 6, width: `${Math.round(part * 100)}%`, backgroundColor: color.ink }} /></View>
    </View>
  );
  return (
    <Screen>
      <Card>
        <Text style={{ fontSize: 38, fontWeight: "800", color: color.ink, letterSpacing: -1 }}>{rupees(t.paise)}</Text>
        <Body>{t.charges} charge{t.charges === 1 ? "" : "s"}, {kwh(t.wh)} kWh</Body>
        {data.past.some((s) => s.test && s.state === "finished") && <Body muted>Includes test charges, where no money was taken.</Body>}
        {data.past.length >= 50 && <Body muted>Counts your latest 50 charges.</Body>}
      </Card>
      <Heading>By month</Heading>
      {t.months.map((m) => bar(m.paise / maxM, new Date(`${m.key}-15T12:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" }), rupees(m.paise)))}
      <Heading>By network</Heading>
      {t.networks.map((n) => bar(n.wh / maxN, n.name, `${kwh(n.wh)} kWh`))}
    </Screen>
  );
}
