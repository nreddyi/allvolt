import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";
import { Text } from "./Text";
import { color } from "./theme";

const Label = ({ title, text }: { title: string; text: string }) => (
  <View style={{ flexDirection: "row", gap: 8, backgroundColor: "#FFF1D2", borderRadius: 11, paddingVertical: 8, paddingHorizontal: 11 }}>
    <Ionicons name="flask-outline" size={17} color={color.amber} />
    <Text style={{ flex: 1, color: color.ink, fontSize: 13, lineHeight: 18 }}><Text style={{ fontSize: 13, fontWeight: "700", color: color.ink }}>{title}</Text> {text}</Text>
  </View>
);
/** Must be shown with any station from a made-up source. */
export const PretendMaps = () => <Label title="Pretend stations." text="Made up for testing. Do not drive to them." />;

/** Must be on every screen that shows a network in testing. pretend: ours, with no chargers behind it. */
export const TestLabel = ({ pretend }: { pretend: boolean }) => (pretend
  ? <Label title="Pretend network." text="No electricity is delivered and no money is taken." />
  : <Label title="Partner in testing." text="This company is still testing its connection. No money is taken." />);
