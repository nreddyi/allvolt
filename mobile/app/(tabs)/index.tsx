import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useStore } from "../../src/store";
import { color, gap } from "../../src/theme";
import { Body, Button, Card, Field, Heading, Screen, Title } from "../../src/ui";
import { NearMe } from "../../src/NearMe";

export default function Home() {
  const router = useRouter(), top = useSafeAreaInsets().top, { vehicle, battery, setBattery } = useStore();
  const [from, setFrom] = useState("Hyderabad"), [to, setTo] = useState(""), [error, setError] = useState("");
  const go = () => {
    const a = from.trim(), b = to.trim();
    if (a.length < 2 || b.length < 2) return setError("Enter where you start and where you are going.");
    if (a.toLowerCase() === b.toLowerCase()) return setError("Choose two different places.");
    setError("");
    router.push({ pathname: "/results", params: { from: a, to: b } });
  };
  return (
    <Screen>
      <View style={[s.hero, { paddingTop: top + 20 }]}>
        <Text style={s.brand}>Allvolt</Text>
        <Title>Where are you driving?</Title>
        <View style={s.trip}>
          <View style={{ flex: 1, gap: 10 }}>
            <Field label="From" value={from} onChangeText={setFrom} placeholder="City or address" returnKeyType="next" />
            <Field label="To" value={to} onChangeText={setTo} placeholder="City or address" returnKeyType="search" onSubmitEditing={go} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Swap from and to" onPress={() => { setFrom(to); setTo(from); }} style={s.swap}>
            <Ionicons name="swap-vertical" size={22} color={color.ink} />
          </Pressable>
        </View>
        {!!error && <Text accessibilityRole="alert" style={{ color: color.ink, fontWeight: "700" }}>{error}</Text>}
        <Button label="Find chargers on the way" onPress={go} />
      </View>
      <Heading>Near you</Heading>
      <NearMe />
      {vehicle ? (
        <Card>
          <Heading>{vehicle.name}</Heading>
          <View style={s.battery}>
            <Pressable accessibilityRole="button" accessibilityLabel="Lower battery level" onPress={() => setBattery(battery - 5)} style={s.step}><Ionicons name="remove" size={22} color={color.ink} /></Pressable>
            <Text accessibilityLiveRegion="polite" style={s.pct}>{battery}%</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Raise battery level" onPress={() => setBattery(battery + 5)} style={s.step}><Ionicons name="add" size={22} color={color.ink} /></Pressable>
          </View>
          <Body muted>Battery now. Used to show which chargers you can reach.</Body>
        </Card>
      ) : (
        <Card>
          <Body>Add your car to see which chargers fit it and which you can reach.</Body>
          <Button kind="second" label="Add a vehicle" onPress={() => router.push("/vehicle")} />
        </Card>
      )}
    </Screen>
  );
}
const s = StyleSheet.create({
  hero: { backgroundColor: color.green, margin: -gap, marginBottom: 0, padding: gap, paddingBottom: 22, gap: 14 },
  brand: { fontSize: 17, fontWeight: "800", color: color.ink },
  trip: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: color.bg, borderRadius: 16, padding: 14 },
  swap: { width: 46, height: 46, borderRadius: 23, backgroundColor: color.green, alignItems: "center", justifyContent: "center" },
  battery: { flexDirection: "row", alignItems: "center", gap: 18 },
  step: { width: 46, height: 46, borderRadius: 23, backgroundColor: color.cardStrong, alignItems: "center", justifyContent: "center" },
  pct: { fontSize: 34, fontWeight: "800", color: color.ink, minWidth: 92, textAlign: "center" },
});
