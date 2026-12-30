import { Ionicons } from "@expo/vector-icons";
import { Pressable, View } from "react-native";
import { Text, TextInput } from "./Text";
import { color } from "./theme";

/** The From and To boxes with a swap button. */
export function Ends({ from, to, onFrom, onTo, onGo }: { from: string; to: string; onFrom(t: string): void; onTo(t: string): void; onGo(): void }) {
  const line = (label: string, value: string, set: (t: string) => void, end: boolean) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, ...(end && { borderTopWidth: 1, borderTopColor: color.line }) }}>
      <View style={{ width: 13, height: 13, borderRadius: end ? 3 : 7, borderWidth: 3, borderColor: color.ink, backgroundColor: end ? color.ink : "transparent" }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 13, color: color.muted, marginTop: 6 }}>{label}</Text>
        <TextInput accessibilityLabel={label} value={value} onChangeText={set} placeholder="City or address" placeholderTextColor={color.muted} maxLength={150} returnKeyType={end ? "search" : "next"} onSubmitEditing={end ? onGo : undefined}
          style={{ fontSize: 16, color: color.ink, minHeight: 34, padding: 0 }} />
      </View>
    </View>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#fff", borderRadius: 18, paddingHorizontal: 14 }}>
      <View style={{ flex: 1 }}>{line("From", from, onFrom, false)}{line("To", to, onTo, true)}</View>
      <Pressable accessibilityRole="button" accessibilityLabel="Swap from and to" onPress={() => { onFrom(to); onTo(from); }} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: color.green, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name="swap-vertical" size={22} color={color.ink} />
      </Pressable>
    </View>
  );
}
