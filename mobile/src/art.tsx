import { useId } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { BrandText, Text } from "./Text";
import { color } from "./theme";

/** Colour blends need a name of their own in every drawing, because hidden screens share the page on the web. */
const useIds = () => { const id = useId().replace(/\W/g, ""); return (n: string) => `${n}${id}`; };
const Fade = ({ id, stops, flat }: { id: string; stops: string[]; flat?: boolean }) => (
  <LinearGradient id={id} x1="0" y1="0" x2={flat ? "1" : "0"} y2={flat ? "0" : "1"}>{stops.map((c, i) => <Stop key={i} offset={i / (stops.length - 1)} stopColor={c} />)}</LinearGradient>
);

export function Bolt({ size, fill }: { size: number; fill?: string }) {
  const id = useIds();
  return (
    <Svg width={size * 0.78} height={size} viewBox="11 0 78 100" aria-hidden>
      <Defs><Fade id={id("b")} stops={["#5FD03A", "#0A9A1B", "#04690E"]} /></Defs>
      <Path d="M66 2L14 56h29L30 98l56-59H56z" fill={fill ?? `url(#${id("b")})`} />
    </Svg>
  );
}
export const Brand = ({ size = 26 }: { size?: number }) => (
  <View accessible accessibilityRole="header" accessibilityLabel="EV ONE" style={{ flexDirection: "row", alignItems: "center", gap: size * 0.12 }}><Bolt size={size * 1.25} /><BrandText size={size}>EV ONE</BrandText></View>
);

/** A white electric SUV of our own design, 320 by 124, facing left. */
function SuvShape({ id }: { id(n: string): string }) {
  return (
    <G>
      <Ellipse cx={160} cy={117} rx={148} ry={6} fill="#0B2B10" opacity={0.16} />
      <Path d="M9 80c0-15 7-22 26-26l47-10c20-20 42-32 80-34 40-2 78 0 104 7 14 5 24 16 30 32 10 3 15 8 15 18v20c-1 6-4 9-11 9H23c-10 0-14-5-14-16z" fill={`url(#${id("body")})`} stroke="#A9B4AE" strokeWidth={1} />
      <Path d="M10 84c50 5 250 5 300-2l-1 8c-1 5-4 7-10 7H23c-9 0-13-4-13-13z" fill="#28323A" />
      <Path d="M96 46c18-16 36-26 66-28l2 28z" fill="#1C2833" /><Path d="M170 17.500c34-1.500 66-1 92 5 9 5 15 13 19 24l-109-.5z" fill="#1C2833" />
      <Path d="M111 45c12-10 24-17 37-21l-17 21zM190 18l22 .5-15 27h-14z" fill="#fff" opacity={0.16} />
      <Path d="M165 17l2 30 3 38M232 19l3 27c0 14-5 27-13 39M96 47c-4 11-4 24-1 38" fill="none" stroke="#9DA9A3" strokeWidth={1.2} />
      <Path d="M148 55h13M212 55h13" stroke="#8B9791" strokeWidth={2.6} strokeLinecap="round" />
      <Path d="M40 60c70-6 190-8 264-5" fill="none" stroke="#fff" strokeWidth={2} opacity={0.9} />
      <Path d="M13 68l36-7-9 9-27 4z" fill="#16202A" /><Path d="M17 69l25-5" stroke="#CFF8D2" strokeWidth={2.4} strokeLinecap="round" />
      <Path d="M288 50l13 2c5 3 7 7 8 13l-20-6z" fill="#C6242B" /><Path d="M83 48l-9-7 13-1z" fill="#C5CEC9" />
      {[66, 250].map((x) => (
        <G key={x}><Path d={`M${x - 29} 96a29 29 0 0 1 58 0z`} fill="#1B242B" /><Circle cx={x} cy={95} r={23} fill="#12181D" /><Circle cx={x} cy={95} r={16.5} fill="#C9D1CD" /><Circle cx={x} cy={95} r={13.5} fill="#39444C" />
          {[0, 72, 144, 216, 288].map((a) => <Path key={a} d={`M${x} 95L${x + 15 * Math.cos((a * Math.PI) / 180)} ${95 + 15 * Math.sin((a * Math.PI) / 180)}`} stroke="#DDE3E0" strokeWidth={4.2} />)}<Circle cx={x} cy={95} r={3.6} fill="#fff" /></G>
      ))}
    </G>
  );
}
const SuvPaint = ({ id }: { id(n: string): string }) => <Fade id={id("body")} stops={["#FFFFFF", "#F4F7F5", "#C8D1CC"]} />;
export function Suv({ width }: { width: number | `${number}%` }) {
  const id = useIds();
  return <View aria-hidden style={{ width, aspectRatio: 320 / 124 }}><Svg width="100%" height="100%" viewBox="0 0 320 124"><Defs><SuvPaint id={id} /></Defs><SuvShape id={id} /></Svg></View>;
}

/** A charging post, 52 by 130. */
const Post = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <G transform={`translate(${x} ${y}) scale(${s})`}>
    <Rect x={-4} y={125} width={60} height={7} rx={2} fill="#B9C4BD" /><Rect x={2} y={0} width={48} height={127} rx={9} fill="#141C1A" /><Rect x={2} y={0} width={48} height={127} rx={9} fill="none" stroke="#1FAE2A" strokeWidth={3} />
    <Rect x={11} y={13} width={30} height={36} rx={5} fill="#0A9A1B" /><Path d="M29 18L18 33h7l-3 11 13-16h-8z" fill="#fff" /><Rect x={12} y={58} width={28} height={4} rx={2} fill="#3B4744" /><Rect x={12} y={68} width={18} height={4} rx={2} fill="#3B4744" />
  </G>
);
const Tree = ({ x, y, s = 1, tone = ["#8CCB7C", "#6DB860"] }: { x: number; y: number; s?: number; tone?: [string, string] | string[] }) => (
  <G transform={`translate(${x} ${y}) scale(${s})`}><Path d="M-3 0h6l1 46h-8z" fill="#8A6B4A" /><Circle cx={0} cy={-14} r={26} fill={tone[0]} /><Circle cx={-20} cy={2} r={17} fill={tone[1]} /><Circle cx={20} cy={0} r={19} fill={tone[1]} /><Circle cx={4} cy={-2} r={16} fill={tone[0]} /></G>
);

export function WelcomeScene() {
  const id = useIds();
  return (
    <View aria-hidden style={{ width: "100%", aspectRatio: 390 / 250 }}>
      <Svg width="100%" height="100%" viewBox="0 0 390 250">
        <Defs><SuvPaint id={id} /><Fade id={id("sky")} stops={["#FFFFFF", "#E9F7E8"]} /><Fade id={id("floor")} stops={["#DDF0DC", "#FFFFFF"]} /></Defs>
        <Rect width={390} height={190} fill={`url(#${id("sky")})`} />
        <Path d="M0 130c60-46 110-40 160-14s110 6 150-22 60-12 80-4v110H0z" fill="#D3ECD0" /><Path d="M0 160c70-28 150-20 210-8s130-10 180-20v70H0z" fill="#BFE2BB" />
        <Rect y={186} width={390} height={64} fill={`url(#${id("floor")})`} /><Tree x={48} y={120} s={1.35} /><Tree x={352} y={140} s={0.8} />
        <Path d="M322 118c26 8 22 66-2 82s-48-4-46-30" fill="none" stroke="#1C2623" strokeWidth={5} strokeLinecap="round" />
        <Post x={300} y={76} s={1.08} /><G transform="translate(18 98)"><SuvShape id={id} /></G>
      </Svg>
    </View>
  );
}

/** A drawing, not a photo of the real place. */
export function StationArt({ wide }: { wide?: boolean }) {
  const id = useIds();
  return (
    <Svg width="100%" height="100%" viewBox={wide ? "0 0 390 180" : "70 10 170 170"} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <Defs><SuvPaint id={id} /><Fade id={id("sky")} stops={["#8FC7E8", "#E8F6EE"]} /><Fade id={id("roof")} stops={["#FFFFFF", "#D9E2DC"]} /><Fade id={id("road")} stops={["#A5B0AA", "#C9D2CC"]} /></Defs>
      <Rect width={390} height={180} fill={`url(#${id("sky")})`} />
      {[[20, 88, 1.2], [96, 78, 1.1], [170, 82, 1], [250, 76, 1.2], [326, 84, 1.1], [384, 80, 1.3]].map(([x, y, s]) => <Tree key={x} x={x!} y={y!} s={s!} tone={["#2F7D3A", "#236A2F"]} />)}
      <Rect y={126} width={390} height={54} fill={`url(#${id("road")})`} /><Path d="M0 128h390" stroke="#7F8B84" strokeWidth={2} />
      <Path d="M34 48L330 30v24L34 68z" fill={`url(#${id("roof")})`} /><Path d="M34 62l296-14v7L34 69z" fill="#0A9A1B" /><Path d="M330 30l36 12v18l-36-6z" fill="#C4D0C8" /><Path d="M330 48l36 6v6l-36-6z" fill="#07700F" />
      <Path d="M62 46l-9 11h6l-3 8 11-12h-6z" fill="#0A9A1B" />
      {[74, 190, 296].map((x) => <Rect key={x} x={x} y={56} width={9} height={76} fill="#E6ECE8" stroke="#B4C0B8" strokeWidth={1} />)}
      <Post x={96} y={76} s={0.5} /><Post x={136} y={76} s={0.5} /><Post x={212} y={74} s={0.5} /><Post x={250} y={74} s={0.5} />
      <G transform="translate(258 104) scale(0.42)"><SuvShape id={id} /></G>
    </Svg>
  );
}

/** The green banner's background, with a charging plug. */
export function BannerArt() {
  const id = useIds();
  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 150" preserveAspectRatio="xMaxYMid slice" aria-hidden style={{ position: "absolute", top: 0, left: 0 }}>
      <Defs><Fade id={id("g")} stops={["#04420B", "#07700F", "#0C9A1C"]} flat /><Fade id={id("p")} stops={["#2A3632", "#0C1312"]} /></Defs>
      <Rect width={360} height={150} fill={`url(#${id("g")})`} /><Circle cx={306} cy={52} r={74} fill="#5BE06A" opacity={0.18} /><Circle cx={306} cy={52} r={44} fill="#8CFF9A" opacity={0.2} />
      <Path d="M360 150c-6-26-22-34-42-40" fill="none" stroke="#0C1312" strokeWidth={13} strokeLinecap="round" />
      <G transform="rotate(-24 290 78)"><Rect x={252} y={54} width={64} height={42} rx={14} fill={`url(#${id("p")})`} /><Rect x={236} y={60} width={20} height={30} rx={4} fill="#1D2825" /><Path d="M228 67h9M228 83h9" stroke="#C7D3CC" strokeWidth={5} strokeLinecap="round" /><Path d="M312 84c14 2 22 10 28 26" stroke="#0C1312" strokeWidth={17} strokeLinecap="round" fill="none" /><Path d="M288 59l-13 18h8l-4 14 15-19h-9z" fill="#5BE06A" /></G>
    </Svg>
  );
}

/** The car with its battery level under it. */
export const Car = ({ level }: { level: number }) => (
  <View accessible accessibilityRole="image" accessibilityLabel={`Battery at ${level} percent`} style={{ alignItems: "center", gap: 10 }}>
    <Suv width="82%" />
    <View style={{ width: "82%", height: 10, borderRadius: 5, backgroundColor: color.line, overflow: "hidden" }}><View style={{ width: `${level}%`, height: 10, borderRadius: 5, backgroundColor: color.green }} /></View>
  </View>
);

/** Open ring that fills with progress, 0 to 1. */
export function Ring({ part, size }: { part: number; size: number }) {
  const r = 86, at = (p: number) => { const a = ((140 + 260 * p) * Math.PI) / 180; return `${100 + r * Math.cos(a)} ${100 + r * Math.sin(a)}`; }, arc = (p: number) => `M${at(0)}A${r} ${r} 0 ${260 * p > 180 ? 1 : 0} 1 ${at(p)}`, id = useIds();
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200" aria-hidden style={{ position: "absolute" }}>
      <Defs><Fade id={id("r")} stops={["#0A8A14", "#3CC63F"]} flat /></Defs>
      <Path d={arc(1)} fill="none" stroke="#CDEFCE" strokeWidth={13} strokeLinecap="round" />{part > 0.004 && <Path d={arc(Math.min(1, part))} fill="none" stroke={`url(#${id("r")})`} strokeWidth={13} strokeLinecap="round" />}
    </Svg>
  );
}

export const Pin = ({ size = 40, tone = color.green }: { size?: number; tone?: string }) => (
  <Svg width={size} height={size * 1.2} viewBox="0 0 40 48" aria-hidden><Path d="M20 2a17 17 0 0 0-17 17c0 12 12 20 17 27 5-7 17-15 17-27A17 17 0 0 0 20 2z" fill={tone} stroke="#fff" strokeWidth={2.5} /><Path d="M23.500 8.500L12.500 21h6.500l-3 9.500L27.500 17h-6.500z" fill="#fff" /></Svg>
);

const TONES: [string, string][] = [["#E3EEFF", "#1B4FB3"], ["#FFE7E2", "#B3261E"], ["#101828", "#FFFFFF"], ["#FFF0CF", "#7A4A00"], ["#E9E3FF", "#4A2DA8"], ["#DDF6DD", "#0A7413"], ["#DDF4F7", "#0B5F6B"]];
/** A letter badge, always the same for one network. Not the company's own logo, which needs its permission. */
export function Badge({ name, size = 40 }: { name: string | null; size?: number }) {
  const n = name?.trim() || "", words = n.replace(/^Demo /, "").split(/\s+/), h = [...n.toLowerCase()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7), [bg, fg] = n ? TONES[((h ^ (h >>> 9)) >>> 0) % TONES.length]! : [color.card, color.muted];
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size * 0.26, alignItems: "center", justifyContent: "center", backgroundColor: bg }}>
      <Text style={{ fontSize: size * 0.4, fontWeight: "700", color: fg }}>{(words.map((w) => w.match(/[a-z0-9]/i)?.[0] ?? "").join("").slice(0, 2) || "?").toUpperCase()}</Text>
    </View>
  );
}
