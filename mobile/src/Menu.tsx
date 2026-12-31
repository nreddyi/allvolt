import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./Text";
import { color } from "./theme";
import type { IconName } from "./ui";

export const tabs = [
  ["index", "/", "Home", "home"], ["explore", "/explore", "Map", "location"], ["charging", "/charging", "Charge", "flash"], ["activity", "/activity", "History", "time"], ["profile", "/profile", "Profile", "person"],
] as const satisfies readonly (readonly [string, string, string, IconName])[];

/** Screens where the driver is in the middle of something, or that have their own button at the bottom. */
const HIDDEN = /^\/(pay|charge|book|station|signin|vehicle)(\/|$)/;
const tabOf = (p: string) => (/^\/compare/.test(p) ? "/explore" : /^\/trip/.test(p) ? "/" : /^\/session/.test(p) ? "/charging" : /^\/(garage|saved|notifications|help)/.test(p) ? "/profile" : p);

/** The bottom menu, with the raised green Charge button in the middle. */
export function Menu() {
  const path = usePathname(), here = tabOf(path), router = useRouter(), bottom = useSafeAreaInsets().bottom;
  if (HIDDEN.test(path)) return null;
  return (
    <View style={{ backgroundColor: color.bg, borderTopWidth: 1, borderTopColor: color.line, paddingBottom: Math.max(bottom, 6), alignItems: "center" }}>
      <View accessibilityRole="tablist" style={{ flexDirection: "row", width: "100%", maxWidth: 560 }}>
        {tabs.map(([name, href, title, icon]) => {
          const on = here === href, main = name === "charging";
          return (
            <Pressable key={name} accessibilityRole="tab" accessibilityLabel={title} aria-selected={on} onPress={() => router.dismissTo(href)} style={{ flex: 1, minHeight: 60, alignItems: "center", justifyContent: "flex-end", paddingBottom: 6, gap: 3 }}>
              {main ? <View style={{ position: "absolute", top: -20, width: 56, height: 56, borderRadius: 28, backgroundColor: color.green, borderWidth: 4, borderColor: color.bg, alignItems: "center", justifyContent: "center" }}><Ionicons name="flash" size={26} color="#fff" /></View>
                : <Ionicons name={on ? icon : `${icon}-outline`} size={23} color={on ? color.green : color.muted} />}
              <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ fontSize: 12, color: on ? color.greenText : color.muted, fontWeight: on ? "700" : "400" }}>{title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
