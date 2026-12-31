import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bolt, WelcomeScene } from "./art";
import { BrandText, Text } from "./Text";
import { color } from "./theme";
import { Button, type IconName } from "./ui";

const DOES: [IconName, string][] = [["location-outline", "Find"], ["calendar-outline", "Book"], ["flash-outline", "Charge"], ["card-outline", "Pay"]];
const Mark = () => <View style={{ alignItems: "center" }}><Bolt size={92} /><View accessible accessibilityRole="header" accessibilityLabel="EV ONE"><BrandText size={50}>EV ONE</BrandText></View><Text style={{ fontSize: 18, color: color.ink }}>One App. Every Charger.</Text></View>;

export const Splash = () => <View style={{ flex: 1, backgroundColor: color.bg, alignItems: "center", justifyContent: "center" }}><Mark /></View>;

export function Welcome({ onDone }: { onDone(signIn: boolean): void }) {
  const inset = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: color.bg }} contentContainerStyle={{ flexGrow: 1, paddingTop: inset.top + 28, paddingBottom: inset.bottom + 16, maxWidth: 560, width: "100%", alignSelf: "center", justifyContent: "space-between", gap: 18 }}>
      <Mark />
      <WelcomeScene />
      <View style={{ flexDirection: "row", gap: 10, paddingHorizontal: 20 }}>
        {DOES.map(([icon, label]) => <View key={label} style={{ flex: 1, alignItems: "center", gap: 8, paddingVertical: 14, borderRadius: 14, backgroundColor: color.card }}><Ionicons name={icon} size={24} color={color.green} /><Text style={{ fontSize: 14, color: color.ink }}>{label}</Text></View>)}
      </View>
      <View style={{ paddingHorizontal: 20, gap: 6 }}>
        <Button label="Get Started" icon="arrow-forward" iconEnd onPress={() => onDone(false)} />
        <Pressable accessibilityRole="button" accessibilityLabel="Already have an account? Log in" onPress={() => onDone(true)} style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 14, color: color.muted }}>Already have an account? <Text style={{ fontSize: 14, fontWeight: "700", color: color.greenText }}>Log In</Text></Text></Pressable>
      </View>
    </ScrollView>
  );
}
