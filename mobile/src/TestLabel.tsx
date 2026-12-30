import { Text, View } from "react-native";
import { color } from "./theme";

/** Must be on every screen that shows a test network. */
export const TestLabel = () => (
  <View style={{ backgroundColor: "#FFE3A8", borderRadius: 12, padding: 12 }}>
    <Text style={{ color: color.ink, fontWeight: "700", fontSize: 15 }}>Test network</Text>
    <Text style={{ color: color.ink, fontSize: 14, lineHeight: 19 }}>These chargers are not real. No electricity is delivered and no money is taken.</Text>
  </View>
);
