import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { StoreProvider } from "../src/store";
import { color } from "../src/theme";

export default function Layout() {
  return (
    <StoreProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerTintColor: color.ink, headerStyle: { backgroundColor: color.bg }, headerShadowVisible: false, contentStyle: { backgroundColor: color.bg }, headerBackTitle: "Back" }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="results" options={{ title: "Chargers" }} />
        <Stack.Screen name="station/[source]/[id]" options={{ title: "Station" }} />
        <Stack.Screen name="vehicle" options={{ title: "Add a vehicle" }} />
      </Stack>
    </StoreProvider>
  );
}
