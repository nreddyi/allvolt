import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Platform } from "react-native";
import { color } from "../../src/theme";
import type { IconName } from "../../src/ui";

const tabs: [string, string, IconName][] = [
  ["index", "Home", "home-outline"], ["explore", "Explore", "search-outline"], ["charging", "Charging", "flash-outline"],
  ["saved", "Saved", "heart-outline"], ["profile", "Profile", "person-outline"],
];

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: color.green, tabBarInactiveTintColor: "#C3CDE4", tabBarStyle: { backgroundColor: color.ink, borderTopWidth: 0, ...(Platform.OS === "web" && { height: 64, paddingBottom: 8 }) }, tabBarLabelStyle: { fontSize: 12, lineHeight: 16 } }}>
      {tabs.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{ title, tabBarIcon: ({ focused }) => <Ionicons name={icon} size={22} color={focused ? color.green : "#C3CDE4"} /> }} />
      ))}
    </Tabs>
  );
}
