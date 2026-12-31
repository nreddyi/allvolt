import Slider from "@react-native-community/slider";
import { View } from "react-native";
import { color } from "./theme";
import { Row } from "./ui";

export const Level = ({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min: number; max: number; step?: number; onChange(n: number): void }) => (
  <View>
    <Row a={label} b={`${value}%`} />
    <Slider accessibilityLabel={label} value={value} minimumValue={min} maximumValue={max} step={step} onValueChange={onChange}
      minimumTrackTintColor={color.green} maximumTrackTintColor={color.line} thumbTintColor={color.green} style={{ height: 44, width: "100%" }} />
  </View>
);
