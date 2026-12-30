import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Badge, Car, Logo } from "./art";
import { Text } from "./Text";
import { color } from "./theme";
import { Body, Button } from "./ui";

const SLIDES = [
  ["Many networks, one map", "Search charging stations from many companies in one place."],
  ["Find chargers on the way", "Enter two places. See every charger between them, and where to stop for your car."],
  ["Know the price before you plug in", "See the cost with GST first, and never pay more than the limit you set."],
] as const;

export const Splash = () => (
  <View style={{ flex: 1, backgroundColor: color.green, alignItems: "center", justifyContent: "center", gap: 20 }}><Logo size={140} ring={color.ink} /><View style={{ alignItems: "center", gap: 4 }}><Text style={{ fontSize: 44, fontWeight: "700", letterSpacing: -2, color: color.ink }}>Allvolt</Text><Text style={{ fontSize: 17, color: color.ink }}>One app. Every EV charger.</Text></View></View>
);

export function Welcome({ onDone }: { onDone(): void }) {
  const [i, setI] = useState(0), inset = useSafeAreaInsets(), [title, text] = SLIDES[i]!;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: color.bg }} contentContainerStyle={{ flexGrow: 1, padding: 22, paddingTop: inset.top + 10, paddingBottom: inset.bottom + 22, maxWidth: 560, width: "100%", alignSelf: "center" }}>
      <Pressable accessibilityRole="button" onPress={onDone} style={{ alignSelf: "flex-end", minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}><Body muted>Skip</Body></Pressable>
      <View style={{ flex: 1, minHeight: 260, alignItems: "center", justifyContent: "center" }}>
        {i === 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 20, width: 232, justifyContent: "center" }}>{["Zeon", "Statiq", "Go EC", "Relux", "Tata Power"].map((n) => <Badge key={n} name={n} size={62} />)}<Logo size={62} /></View>}
        {i === 1 && <Car level={62} id="welcome" />}
        {i === 2 && <View style={{ width: "100%", maxWidth: 300, backgroundColor: color.card, borderRadius: 16, padding: 20, gap: 8 }}><Body muted>Example</Body><Text style={{ fontSize: 44, fontWeight: "700", color: color.ink, letterSpacing: -2 }}>₹448.40</Text><Body>20 kWh at ₹19.00, with 18% GST</Body></View>}
      </View>
      <Text accessibilityRole="header" style={{ fontSize: 32, lineHeight: 38, fontWeight: "700", letterSpacing: -1, color: color.ink }}>{title}</Text>
      <View style={{ minHeight: 86, paddingTop: 10 }}><Body muted>{text}</Body></View>
      <View accessibilityLabel={`Page ${i + 1} of 3`} style={{ flexDirection: "row", gap: 7, marginBottom: 18 }}>{SLIDES.map((_, n) => <View key={n} style={{ height: 6, borderRadius: 3, width: n === i ? 30 : 10, backgroundColor: n === i ? color.ink : color.line }} />)}</View>
      <Button label={i < 2 ? "Next" : "Get started"} onPress={() => (i < 2 ? setI(i + 1) : onDone())} />
    </ScrollView>
  );
}
