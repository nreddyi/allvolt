import { Ionicons } from "@expo/vector-icons";
import { Pressable, View } from "react-native";
import { Text } from "./Text";
import { color } from "./theme";

export interface Bay { key: string; name?: string; kw: number | null; type: string; note: string; price?: string; state: "free" | "busy" | "broken" | "unknown" }
/** One button per charging point. The chosen one is filled green; a dashed edge means not working or not known. */
export const Bays = ({ items, chosen, onChoose }: { items: Bay[]; chosen: string | null; onChoose(key: string): void }) => (
  <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
    {items.map((b) => {
      const on = b.key === chosen;
      return (
        <Pressable key={b.key} accessibilityRole="radio" aria-checked={on} accessibilityLabel={[b.name, b.kw && `${b.kw} kW`, b.type, b.price, b.note].filter(Boolean).join(", ")} onPress={() => onChoose(b.key)}
          style={({ pressed }) => ({ flexGrow: 1, flexBasis: "46%", maxWidth: items.length === 1 ? undefined : "49%", minHeight: 132, borderRadius: 14, borderWidth: 2, padding: 12, gap: 8, justifyContent: "space-between", opacity: pressed ? 0.8 : 1,
            borderColor: on ? color.ink : color.line, borderStyle: !on && (b.state === "broken" || b.state === "unknown") ? "dashed" : "solid", backgroundColor: on ? color.green : b.state === "busy" || b.state === "broken" ? color.card : color.bg })}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 6 }}>
            <Text style={{ flex: 1, fontSize: b.kw ? 28 : 18, lineHeight: 34, fontWeight: "700", letterSpacing: -1, color: color.ink }}>{b.kw ? Math.round(b.kw * 10) / 10 : "–"}<Text style={{ fontSize: 14, letterSpacing: 0, color: color.ink }}> kW</Text></Text>
            <Ionicons name={on ? "checkmark-circle" : "ellipse-outline"} size={24} color={on ? color.ink : color.muted} />
          </View>
          <View style={{ gap: 2 }}>
            {!!b.name && <Text style={{ fontSize: 15, fontWeight: "700", color: color.ink }}>{b.name}</Text>}
            <Text style={{ fontSize: 14, color: color.ink }}>{b.type}</Text>
            {!!b.price && <Text style={{ fontSize: 14, color: color.ink }}>{b.price}</Text>}
            <Text style={{ fontSize: 14, fontWeight: "700", color: on ? color.ink : b.state === "free" ? color.greenText : b.state === "busy" ? color.amber : color.muted }}>{b.note}</Text>
          </View>
        </Pressable>
      );
    })}
  </View>
);
