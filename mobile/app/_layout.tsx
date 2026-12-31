import { useFonts } from "expo-font";
import { Stack, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { FreeWatcher } from "../src/FreeWatcher";
import { Menu } from "../src/Menu";
import { StoreProvider, useStore } from "../src/store";
import { font, Inter_400Regular, Inter_600SemiBold, Inter_700Bold, Inter_900Black_Italic } from "../src/Text";
import { color } from "../src/theme";
import { Splash, Welcome } from "../src/Welcome";

const SCREENS: [string, string][] = [
  ["trip", "Trip Planner"], ["compare", "Price Comparison"], ["station/[source]/[id]", "Station Details"], ["charge/[network]/[station]", "Select Charger"], ["book/[network]/[station]/[connector]", "Book Charging Slot"], ["pay", "Payment"], ["session/[id]", "Your charge"],
  ["garage", "EV garage"], ["vehicle", "Add a vehicle"], ["saved", "Saved stations"], ["notifications", "Notifications"], ["signin", "Sign in"], ["help", "Help and support"],
];

export default function Layout() {
  // If a font cannot load, the app still opens with the phone's own font.
  const [fonts, failed] = useFonts({ Inter_400Regular, Inter_600SemiBold, Inter_700Bold, Inter_900Black_Italic });
  return <StoreProvider><StatusBar style="dark" /><App fonts={fonts || failed !== null} /></StoreProvider>;
}
function App({ fonts }: { fonts: boolean }) {
  const router = useRouter(), { ready, welcomed, welcome } = useStore();
  const open = fonts && ready && welcomed;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerTintColor: color.ink, headerTitleAlign: "center", headerTitleStyle: { fontFamily: font(600), fontSize: 18 }, headerStyle: { backgroundColor: color.bg }, headerShadowVisible: false, contentStyle: { backgroundColor: color.bg }, headerBackTitle: "Back" }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {SCREENS.map(([name, title]) => <Stack.Screen key={name} name={name} options={{ title }} />)}
      </Stack>
      </View>
      <Menu />
      {open ? <FreeWatcher /> : <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>{fonts && ready ? <Welcome onDone={(signIn) => { welcome(); if (signIn) router.push("/signin"); }} /> : <Splash />}</View>}
    </View>
  );
}
