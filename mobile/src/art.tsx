import { View } from "react-native";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, Rect } from "react-native-svg";
import { Text } from "./Text";
import { color } from "./theme";

export const Logo = ({ size, ring = color.green, bolt = color.ink }: { size: number; ring?: string; bolt?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
    <Path d="M50 6a44 44 0 1 0 44 44" fill="none" stroke={ring} strokeWidth={11} strokeLinecap="round" />
    <Path d="M57 20L31 56h17l-5 25 28-37H53z" fill={bolt} /><Circle cx={82} cy={19} r={7} fill={ring} />
  </Svg>
);

/** The car fills with green up to its battery level. */
export const Car = ({ level, id }: { level: number; id: string }) => (
  <View accessible accessibilityRole="image" accessibilityLabel={`Battery at ${level} percent`} style={{ width: "100%", aspectRatio: 340 / 130 }}>
    <Svg width="100%" height="100%" viewBox="0 0 340 130">
      <Defs><ClipPath id={id}><Path d="M14 92c0-20 8-28 40-32 22-24 42-38 84-38h42c38 0 58 16 80 38 38 3 62 10 64 30 1 9-4 12-10 12H26c-8 0-12-3-12-10z" /></ClipPath></Defs>
      <Ellipse cx={170} cy={118} rx={158} ry={7} fill="#030918" />
      <G clipPath={`url(#${id})`}><Rect width={340} height={130} fill="#22376B" /><Rect width={14 + level * 3.1} height={130} fill={color.green} /><Path d="M0 86h340v44H0z" fill="#04102E" opacity={0.22} /></G>
      <Path d="M72 58c18-18 34-26 64-27v27zM146 31h34c28 0 44 9 62 27h-96z" fill={color.ink} />
      <Path d="M150 72h20" stroke={color.ink} strokeWidth={4} strokeLinecap="round" /><Path d="M302 74h18" stroke="#F1F5FF" strokeWidth={6} strokeLinecap="round" /><Path d="M16 80h12" stroke="#FF8D8D" strokeWidth={6} strokeLinecap="round" />
      {[78, 262].map((x) => <G key={x}><Circle cx={x} cy={98} r={22} fill="#030918" /><Circle cx={x} cy={98} r={12} fill="#A9B8DA" /><Circle cx={x} cy={98} r={4} fill="#030918" /></G>)}
    </Svg>
  </View>
);

const COLORS = ["#FFD84A", "#6FD3FF", "#FF9D76", "#C9B3FF", "#FF9FC6", "#8FE3B0", "#F2C6A0"];
const SHAPES = [{ borderRadius: 0.3 }, { borderRadius: 0.5 }, { borderRadius: 0.5, borderBottomLeftRadius: 0.2 }, { borderRadius: 0.5, borderTopLeftRadius: 0.15, borderBottomRightRadius: 0.15 }];
/** A letter badge, always the same for one network. Not the company's own logo, which needs its permission. */
export function Badge({ name, size = 40 }: { name: string | null; size?: number }) {
  const n = name?.trim() || "", h = [...n.toLowerCase()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const shape = Object.fromEntries(Object.entries(SHAPES[h % 4]!).map(([k, v]) => [k, v * size]));
  return (
    <View aria-hidden style={[{ width: size, height: size, alignItems: "center", justifyContent: "center", backgroundColor: n ? COLORS[h % 7] : color.cardStrong }, shape]}>
      <Text style={{ fontSize: size * 0.42, fontWeight: "700", color: color.ink }}>{(n.match(/[a-z0-9]/i)?.[0] ?? "?").toUpperCase()}</Text>
    </View>
  );
}
