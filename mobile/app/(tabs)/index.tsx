import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ends } from "../../src/Ends";
import { Nearby } from "../../src/Nearby";
import { useStore } from "../../src/store";
import { Text } from "../../src/Text";
import { color, gap } from "../../src/theme";
import { Body, Button, Card, Heading, IconButton, Screen, Title } from "../../src/ui";
import type { Position } from "../../src/types";
import { MY_LOCATION, whereAmI } from "../../src/whereAmI";
import { useNotices } from "../../src/useNotices";
import { Ionicons } from "@expo/vector-icons";

export default function Home() {
  const router = useRouter(), top = useSafeAreaInsets().top, { vehicle, battery, lastPlace } = useStore(), { unread } = useNotices();
  const [from, setFrom] = useState("Hyderabad"), [to, setTo] = useState(""), [error, setError] = useState("");
  const [here, setHere] = useState<Position | null>(null), [finding, setFinding] = useState(false);
  const startHere = async () => {
    setFinding(true); setError("");
    const p = await whereAmI();
    setFinding(false);
    if (typeof p === "string") setError(p); else { setHere(p); setFrom(MY_LOCATION); }
  };
  const go = () => {
    const a = from.trim(), b = to.trim();
    if (a.length < 2 || b.length < 2) return setError("Enter where you start and where you are going.");
    if (a.toLowerCase() === b.toLowerCase()) return setError("Choose two different places.");
    setError("");
    router.push({ pathname: "/trip", params: a === MY_LOCATION && here ? { from: `${here.lat.toFixed(5)},${here.lng.toFixed(5)}`, fromName: a, to: b } : { from: a, to: b } });
  };
  return (
    <Screen>
      <View style={{ backgroundColor: color.green, margin: -gap, marginBottom: 0, padding: gap, paddingTop: top + 14, paddingBottom: 22, gap: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <IconButton icon="person" label="Profile" bg="#ffffff80" onPress={() => router.push("/profile")} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, fontWeight: "600", color: color.ink }}>{greeting()}</Text>
            <Text style={{ fontSize: 14, color: color.ink }}>{vehicle ? `${vehicle.name}, ${battery}%` : lastPlace}</Text>
          </View>
          <IconButton icon="notifications-outline" label={unread ? "Notifications, new" : "Notifications"} dot={unread} bg="#ffffff80" onPress={() => router.push("/notifications")} />
        </View>
        <Title>Where are you driving?</Title>
        <Ends from={from} to={to} onFrom={setFrom} onTo={setTo} onGo={go} />
        {!!error && <Text accessibilityRole="alert" style={{ color: color.ink, fontWeight: "700" }}>{error}</Text>}
        <Pressable accessibilityRole="button" disabled={finding} onPress={startHere} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32, alignSelf: "flex-start" }}>
          <Ionicons name="locate" size={18} color={color.ink} /><Text style={{ fontSize: 15, fontWeight: "600", color: color.ink }}>{finding ? "Finding you…" : "Start from my location"}</Text>
        </Pressable>
        <Button label="Find chargers on the way" onPress={go} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Heading>Near {lastPlace}</Heading>
        <Pressable accessibilityRole="button" onPress={() => router.push("/explore")} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ color: color.greenText, fontWeight: "600", fontSize: 15 }}>Open map</Text></Pressable>
      </View>
      <Pressable accessibilityRole="search" accessibilityLabel="Where do you want to charge?" onPress={() => router.push("/explore")} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: color.line, backgroundColor: color.card, paddingHorizontal: 14 }}>
        <Ionicons name="search" size={20} color={color.muted} /><Body muted>Where do you want to charge?</Body>
      </Pressable>
      <Nearby compact />
      {!vehicle && <Card><Body>Add your car to see which chargers fit it and which you can reach.</Body><Button kind="second" label="Add a vehicle" onPress={() => router.push("/vehicle")} /></Card>}
    </Screen>
  );
}
function greeting(): string { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }
