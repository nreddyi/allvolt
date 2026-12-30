import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, type TextInputProps, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Badge } from "./art";
import { batteryOnArrival, driveMinutes, duration, fits, reportedRate, RESERVE, status, topKw } from "./logic";
import { Text, TextInput } from "./Text";
import { color, gap } from "./theme";
import type { SourceInfo, Station, Vehicle } from "./types";

export type IconName = ComponentProps<typeof Ionicons>["name"];

/** The footer stays on screen while the rest scrolls. */
export function Screen({ children, top, clear, footer }: { children: ReactNode; top?: boolean; clear?: boolean; footer?: ReactNode }) {
  const inset = useSafeAreaInsets();
  const body = (
    <ScrollView style={[s.screen, clear && { backgroundColor: "transparent" }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      contentContainerStyle={{ padding: gap, paddingTop: top ? inset.top + 16 : 16, paddingBottom: 32, gap, width: "100%", maxWidth: 640, alignSelf: "center" }}>
      {children}
    </ScrollView>
  );
  return footer ? (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      {body}
      <View style={{ borderTopWidth: 1, borderTopColor: color.line, padding: gap, paddingTop: 12, paddingBottom: Math.max(inset.bottom, 12), gap: 8, width: "100%", maxWidth: 640, alignSelf: "center" }}>{footer}</View>
    </View>
  ) : body;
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

export function StationRow({ station, vehicle, battery, onPress, best }: { station: Station; vehicle: Vehicle | null; battery: number; onPress(): void; best?: boolean }) {
  const rate = reportedRate(station), st = status(station), kw = topKw(station), arrive = batteryOnArrival(station.kmFromStart, vehicle, battery);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && { backgroundColor: color.card }]}>
      <View style={{ width: 62 }}>
        {kw ? <><Text style={s.kw}>{Math.round(kw * 10) / 10}</Text><Text style={s.small}>kW</Text></> : <Text style={s.small}>Power not listed</Text>}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          {station.operator && <Badge name={station.operator} size={26} />}
          <Text style={[s.name, { flex: 1 }]}>{station.name}</Text>
        </View>
        {best && <Text style={{ fontSize: 14, fontWeight: "700", color: color.greenText }}>Best match{vehicle ? " for your car" : ""}</Text>}
        <Text style={s.small}>{[station.operator, [...new Set(station.connectors.map((c) => c.type).filter((t) => t !== "Other"))].join(", ")].filter(Boolean).join(". ")}</Text>
        <Text style={s.small} numberOfLines={2}>{station.address}</Text>
        <Text style={{ fontSize: 14, color: toneColor[st.tone], fontWeight: "600" }}>{st.text}{st.detail ? `, ${st.detail}` : ""}</Text>
        {station.kmAway !== null && <Text style={s.small}>{station.kmAway} km, about {duration(driveMinutes(station.kmAway))}</Text>}
        {station.kmFromStart !== null && (
          <Text style={s.small}>After {Math.round(station.kmFromStart)} km{station.detourKm !== null ? `, ${station.detourKm} km detour` : ""}</Text>
        )}
        {arrive !== null && (arrive < RESERVE
          ? <Text style={[s.small, { color: color.amber }]}>Too far without charging first</Text>
          : <Text style={s.small}>Arrive with about {arrive}%</Text>)}
        {fits(station, vehicle) === false && <Text style={[s.small, { color: color.amber }]}>Does not fit your car</Text>}
      </View>
      <View style={{ alignItems: "flex-end", gap: 6 }}>
        {rate !== null && <View style={{ alignItems: "flex-end" }}><Text style={{ fontSize: 15, fontWeight: "700", color: color.ink }}>₹{rate}</Text><Text style={s.small}>per kWh</Text></View>}
        <Ionicons name="chevron-forward" size={18} color={color.muted} />
      </View>
    </Pressable>
  );
}

export function Facts({ items }: { items: [string, string][] }) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {items.map(([a, b]) => <View key={b} style={s.fact}><Text style={s.factN}>{a}</Text><Text style={s.small}>{b}</Text></View>)}
    </View>
  );
}
export function Segments<T extends string>({ items, value, onChange }: { items: [T, string][]; value: T; onChange(v: T): void }) {
  return (
    <View accessibilityRole="tablist" style={s.seg}>
      {items.map(([k, label]) => (
        <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: k === value }} onPress={() => onChange(k)} style={[s.segItem, k === value && { backgroundColor: color.green }]}>
          <Text style={{ fontWeight: "600", fontSize: 15, color: color.ink }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export const Row = ({ a, b, strong }: { a: string; b: string; strong?: boolean }) => (
  <View style={s.pair}><Text style={[s.body, { flex: 1 }, strong && s.factN]}>{a}</Text><Text style={[s.body, { fontWeight: "600", textAlign: "right" }, strong && s.factN]}>{b}</Text></View>
);
export const Bar = ({ part, fill = color.ink, height = 12 }: { part: number; fill?: string; height?: number }) => (
  <View style={{ height, borderRadius: height / 2, backgroundColor: color.cardStrong, overflow: "hidden" }}><View style={{ height, width: `${Math.round(Math.max(0, Math.min(1, part)) * 100)}%`, backgroundColor: fill, borderRadius: height / 2 }} /></View>
);
export function MenuRow({ icon, label, onPress, note }: { icon: IconName; label: string; onPress(): void; note?: string }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.menu}>
      <Ionicons name={icon} size={22} color={color.ink} /><Text style={[s.body, { flex: 1 }]}>{label}</Text>
      {note && <Text style={s.small}>{note}</Text>}<Ionicons name="chevron-forward" size={18} color={color.muted} />
    </Pressable>
  );
}
export const IconButton = ({ icon, label, onPress, dot, bg = color.card }: { icon: IconName; label: string; onPress(): void; dot?: boolean; bg?: string }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[s.icon, { backgroundColor: bg }]}>
    <Ionicons name={icon} size={22} color={color.ink} />{dot && <View style={s.dot} />}
  </Pressable>
);

const s = StyleSheet.create({
  fact: { flex: 1, backgroundColor: color.card, borderRadius: 12, padding: 12 },
  factN: { fontSize: 19, lineHeight: 25, fontWeight: "700", color: color.ink },
  seg: { flexDirection: "row", backgroundColor: color.card, borderRadius: 15, padding: 4 },
  segItem: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  pair: { flexDirection: "row", justifyContent: "space-between", gap: 12, alignItems: "baseline" },
  menu: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, borderBottomWidth: 1, borderBottomColor: color.line },
  icon: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  dot: { position: "absolute", top: 10, right: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: color.red },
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
