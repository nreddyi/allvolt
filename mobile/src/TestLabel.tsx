import { View } from "react-native";
import { Text } from "./Text";
import { color } from "./theme";

/** Must be on every screen that shows a network in testing. pretend: ours, with no chargers behind it. */
/** Must be shown with any station from a made-up source. */
export const PretendMaps = () => (
  <View style={{ backgroundColor: "#FFE3A8", borderRadius: 12, padding: 12 }}>
    <Text style={{ color: color.ink, fontWeight: "700", fontSize: 15 }}>Pretend Google Maps</Text>
    <Text style={{ color: color.ink, fontSize: 14, lineHeight: 19 }}>These stations and their free counts are made up for testing. Do not drive to them.</Text>
  </View>
);

export const TestLabel = ({ pretend }: { pretend: boolean }) => (
  <View style={{ backgroundColor: "#FFE3A8", borderRadius: 12, padding: 12 }}>
    <Text style={{ color: color.ink, fontWeight: "700", fontSize: 15 }}>{pretend ? "Pretend network" : "Partner in testing"}</Text>
    <Text style={{ color: color.ink, fontSize: 14, lineHeight: 19 }}>
      {pretend ? "These chargers are not real. No electricity is delivered and no money is taken." : "This company is still testing its connection. No money is taken."}
    </Text>
  </View>
);
