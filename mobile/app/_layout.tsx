import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { FreeWatcher } from "../src/FreeWatcher";
import { Menu } from "../src/Menu";
import { StoreProvider, useStore } from "../src/store";
import { font, Lexend_400Regular, Lexend_600SemiBold, Lexend_700Bold } from "../src/Text";
import { color } from "../src/theme";
import { Splash, Welcome } from "../src/Welcome";

const SCREENS: [string, string][] = [
  ["trip", "Chargers on the way"], ["station/[source]/[id]", "Station"], ["charge/[network]/[station]", "Choose a charger"], ["pay", "Payment"], ["session/[id]", "Your charge"],
  ["garage", "EV garage"], ["vehicle", "Add a vehicle"], ["saved", "Saved stations"], ["notifications", "Notifications"], ["signin", "Sign in"], ["help", "Help and support"],
];

export default function Layout() {
  // If a font cannot load, the app still opens with the phone's own font.
  const [fonts, failed] = useFonts({ Lexend_400Regular, Lexend_600SemiBold, Lexend_700Bold });
  return <StoreProvider><StatusBar style="dark" /><App fonts={fonts || failed !== null} /></StoreProvider>;
}
function App({ fonts }: { fonts: boolean }) {
  const { ready, welcomed, welcome } = useStore();
  const open = fonts && ready && welcomed;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
      <Stack screenOptions={{ headerTintColor: color.ink, headerTitleStyle: { fontFamily: font(600), fontSize: 19 }, headerStyle: { backgroundColor: color.bg }, headerShadowVisible: false, contentStyle: { backgroundColor: color.bg }, headerBackTitle: "Back" }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {SCREENS.map(([name, title]) => <Stack.Screen key={name} name={name} options={{ title }} />)}
      </Stack>
      </View>
      <Menu />
      {open ? <FreeWatcher /> : <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>{fonts && ready ? <Welcome onDone={welcome} /> : <Splash />}</View>}
    </View>
  );
}
