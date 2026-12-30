import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, type TextInputProps, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { batteryOnArrival, fits, RESERVE, status, topKw } from "./logic";
import { color, gap } from "./theme";
import type { SourceInfo, Station, Vehicle } from "./types";

export type IconName = ComponentProps<typeof Ionicons>["name"];

export function Screen({ children, top }: { children: ReactNode; top?: boolean }) {
  const inset = useSafeAreaInsets();
  return (
    <ScrollView style={s.screen} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: gap, paddingTop: top ? inset.top + 16 : 16, paddingBottom: 32, gap, width: "100%", maxWidth: 640, alignSelf: "center" }}>
      {children}
    </ScrollView>
  );
}
export const Title = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" style={s.title}>{children}</Text>;
export const Heading = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" style={s.heading}>{children}</Text>;
export const Body = ({ children, muted }: { children: ReactNode; muted?: boolean }) => <Text style={[s.body, muted && { color: color.muted }]}>{children}</Text>;
export const Card = ({ children }: { children: ReactNode }) => <View style={s.card}>{children}</View>;

export function Button({ label, onPress, kind = "main", icon, disabled }: {
  label: string; onPress(): void; kind?: "main" | "second" | "danger"; icon?: IconName; disabled?: boolean;
}) {
  const fg = kind === "main" ? color.onNavy : kind === "danger" ? color.red : color.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.button, { backgroundColor: kind === "main" ? color.ink : color.cardStrong, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}>
      {icon && <Ionicons name={icon} size={20} color={fg} />}
      <Text style={[s.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, ...p }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={color.muted} maxLength={150} {...p} style={s.input} />
    </View>
  );
}

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress(): void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[s.chip, on && { backgroundColor: color.ink, borderColor: color.ink }]}>
      <Text style={{ color: on ? color.onNavy : color.ink, fontWeight: "600", fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export const Loading = ({ label }: { label: string }) => (
  <View style={s.center}><ActivityIndicator color={color.ink} /><Body muted>{label}</Body></View>
);
export const Problem = ({ message, onRetry }: { message: string; onRetry?(): void }) => (
  <Card><Text accessibilityRole="alert" style={[s.body, { color: color.amber, fontWeight: "600" }]}>{message}</Text>
    {onRetry && <Button kind="second" label="Try again" onPress={onRetry} />}</Card>
);

/** Every source must be credited wherever its data is shown. */
export const Credit = ({ info }: { info: SourceInfo }) => (
  <View style={{ gap: 4 }}>
    <Text style={s.small}>Results from {info.attribution}</Text>
    {info.notice && <Text style={s.small}>{info.notice}</Text>}
  </View>
);

export const toneColor = { good: color.greenText, warn: color.amber, none: color.muted };

export function StationRow({ station, vehicle, battery, onPress }: { station: Station; vehicle: Vehicle | null; battery: number; onPress(): void }) {
  const st = status(station), kw = topKw(station), arrive = batteryOnArrival(station.kmFromStart, vehicle, battery);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: color.card }]}>
      <View style={{ width: 62 }}>
        {kw ? <><Text style={s.kw}>{Math.round(kw * 10) / 10}</Text><Text style={s.small}>kW</Text></> : <Text style={s.small}>Power not listed</Text>}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.name}>{station.name}</Text>
        <Text style={s.small} numberOfLines={2}>{station.address}</Text>
        <Text style={{ fontSize: 14, color: toneColor[st.tone], fontWeight: "600" }}>{st.text}{st.detail ? `, ${st.detail}` : ""}</Text>
        {station.kmFromStart !== null && (
          <Text style={s.small}>After {Math.round(station.kmFromStart)} km{station.detourKm !== null ? `, ${station.detourKm} km detour` : ""}</Text>
        )}
        {arrive !== null && (arrive < RESERVE
          ? <Text style={[s.small, { color: color.amber }]}>Too far without charging first</Text>
          : <Text style={s.small}>Arrive with about {arrive}%</Text>)}
        {fits(station, vehicle) === false && <Text style={[s.small, { color: color.amber }]}>Does not fit your car</Text>}
      </View>
      <Ionicons name="chevron-forward" size={18} color={color.muted} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  title: { fontSize: 31, lineHeight: 36, fontWeight: "800", color: color.ink, letterSpacing: -0.8 },
  heading: { fontSize: 20, fontWeight: "700", color: color.ink },
  body: { fontSize: 16, lineHeight: 23, color: color.ink },
  small: { fontSize: 14, lineHeight: 19, color: color.muted },
  card: { backgroundColor: color.card, borderRadius: 14, padding: gap, gap: 10 },
  button: { minHeight: 54, borderRadius: 27, paddingHorizontal: 20, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  buttonText: { fontSize: 16, fontWeight: "700" },
  label: { fontSize: 14, color: color.muted },
  input: { minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: color.line, backgroundColor: color.bg, color: color.ink, paddingHorizontal: 14, fontSize: 16 },
  chip: { minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: color.line },
  center: { alignItems: "center", gap: 10, paddingVertical: 32 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: color.line },
  kw: { fontSize: 24, fontWeight: "800", color: color.ink, letterSpacing: -0.8 },
  name: { fontSize: 16, fontWeight: "700", color: color.ink },
});
