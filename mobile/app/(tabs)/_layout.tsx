import { Ionicons } from "@expo/vector-icons";
import { Tabs, usePathname, useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../../src/Text";
import { color } from "../../src/theme";
import type { IconName } from "../../src/ui";

const tabs = [
  ["index", "/", "Home", "home-outline"], ["explore", "/explore", "Explore", "map-outline"], ["charging", "/charging", "Charging", "flash-outline"], ["activity", "/activity", "Activity", "list-outline"], ["profile", "/profile", "Profile", "person-outline"],
] as const satisfies readonly (readonly [string, string, string, IconName])[];

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.bg } }} tabBar={() => <Menu />}>
      {tabs.map(([name, , title]) => <Tabs.Screen key={name} name={name} options={{ title }} />)}
    </Tabs>
  );
}

/** The floating menu, with the green Charging button in the middle. */
function Menu() {
  const path = usePathname(), router = useRouter(), bottom = useSafeAreaInsets().bottom;
  return (
    <View style={{ backgroundColor: color.bg, paddingHorizontal: 12, paddingTop: 6, paddingBottom: Math.max(bottom, 12), alignItems: "center" }}>
      <View accessibilityRole="tablist" style={{ flexDirection: "row", width: "100%", maxWidth: 560, backgroundColor: color.ink, borderRadius: 33, padding: 5 }}>
        {tabs.map(([name, href, title, icon]) => {
          const on = path === href, main = name === "charging", fg = main ? color.ink : on ? color.green : "#C3CDE4";
          return (
            <Pressable key={name} accessibilityRole="tab" accessibilityLabel={title} accessibilityState={{ selected: on }} onPress={() => router.navigate(href)}
              style={{ flex: 1, minHeight: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", gap: 3, backgroundColor: main ? color.green : "transparent" }}>
              <Ionicons name={icon} size={22} color={fg} /><Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontSize: 12, color: fg, fontWeight: on ? "600" : "400", letterSpacing: -0.2 }}>{title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
