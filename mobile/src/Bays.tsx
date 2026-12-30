import { View } from "react-native";
import { Text } from "./Text";
import { color } from "./theme";

export interface Bay { key: string; kw: number | null; type: string; note: string; state: "free" | "busy" | "broken" | "unknown" }
/** One block per charging point: green is free, grey is in use, a dashed edge is not working or not known. */
export const Bays = ({ items }: { items: Bay[] }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
    {items.map((b) => (
      <View key={b.key} accessible style={{ flexGrow: 1, flexBasis: "30%", maxWidth: items.length < 3 ? undefined : "48%", minHeight: 120, borderRadius: 14, borderWidth: 2, padding: 12, justifyContent: "space-between",
        borderColor: b.state === "free" ? color.ink : color.line, borderStyle: b.state === "broken" || b.state === "unknown" ? "dashed" : "solid", backgroundColor: b.state === "free" ? color.green : b.state === "busy" ? color.cardStrong : color.bg }}>
        <View><Text style={{ fontSize: b.kw ? 28 : 18, lineHeight: 34, fontWeight: "700", letterSpacing: -1, color: color.ink }}>{b.kw ? Math.round(b.kw * 10) / 10 : "–"}</Text><Text style={{ fontSize: 14, color: color.ink }}>kW</Text></View>
        <View><Text style={{ fontSize: 14, color: color.ink }}>{b.type}</Text><Text style={{ fontSize: 14, fontWeight: "600", color: color.ink }}>{b.note}</Text></View>
      </View>
    ))}
  </View>
);
