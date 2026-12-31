import { useMemo, useRef, useState } from "react";
import { PanResponder, Pressable, View } from "react-native";
import Svg, { Circle, G, Line, Path } from "react-native-svg";
import { Pin } from "./art";
import { Basemap } from "./Basemap";
import cities from "./cities.json";
import { freeOf, topKw } from "./logic";
import { Text } from "./Text";
import { color } from "./theme";
import type { Position, Station } from "./types";
import { IconButton } from "./ui";

interface Camera { lat: number; lng: number; /** Pixels per degree. */ zoom: number }
const PIN = 34;

const luck = (n: number, salt: number) => { const x = Math.sin(n * 127.1 + salt * 311.7) * 43758.5453; return x - Math.floor(x); };
/** A made-up street grid with a few parks. The same place always gets the same streets. */
function Streets({ lat, lng, zoom, k, mid, width, height }: Camera & { k: number; mid: number; width: number; height: number }) {
  const step = 0.04 / 2 ** Math.max(0, Math.floor(Math.log2((zoom * 0.04) / 44))), at = (n: number, salt: number) => (n + (luck(Math.round(n * step * 1e5), salt) - 0.5) * 0.5) * step;
  const x = (g: number) => width / 2 + (g - lng) * k * zoom, y = (t: number) => mid - (t - lat) * zoom, tilt = height * 0.12;
  const across = Array.from({ length: Math.ceil(width / (k * zoom * step)) + 5 }, (_, i) => Math.floor((lng - width / 2 / (k * zoom)) / step) - 2 + i), down = Array.from({ length: Math.ceil(height / (zoom * step)) + 5 }, (_, i) => Math.floor((lat - (height - mid) / zoom) / step) - 2 + i);
  const v = across.map((n) => ({ n, x: x(at(n, 1)) })), h = down.map((n) => ({ n, y: y(at(n, 2)) }));
  return (
    <G>
      {v.flatMap((a, i) => h.flatMap((b, j) => (luck(a.n * 131 + b.n, 5) < 0.09 && v[i + 1] && h[j + 1] ? [<Path key={`${a.n}/${b.n}`} d={`M${a.x} ${b.y}L${v[i + 1]!.x} ${b.y - 4}L${v[i + 1]!.x} ${h[j + 1]!.y}L${a.x} ${h[j + 1]!.y}z`} fill="#D5EBD0" />] : [])))}
      {v.map((a) => <Line key={a.n} x1={a.x - tilt / 2} y1={0} x2={a.x + tilt / 2} y2={height} stroke="#fff" strokeWidth={a.n % 3 ? 2.5 : 6} />)}
      {h.map((a) => <Line key={a.n} x1={0} y1={a.y + 14} x2={width} y2={a.y - 14} stroke="#fff" strokeWidth={a.n % 3 ? 2.5 : 6} />)}
    </G>
  );
}

/** Stations over main roads, rivers and city names. Works without a map key. Local streets are not included. */
export function StationMap({ stations, ends, me, stops = [], height, onPress, flat, pretend, topPad = 0, bottomPad = 0, onLocate }: {
  stations: Station[]; ends?: [Position, Position] | null; me?: Position | null; stops?: Station[]; height: number; onPress(s: Station): void;
  /** Fills its place without rounded corners. */ flat?: boolean;
  /** Draws made-up streets, for made-up stations only. */ pretend?: boolean;
  /** Space covered by other parts of the screen. */ topPad?: number; bottomPad?: number; onLocate?(): void;
}) {
  const [width, setWidth] = useState(0), [moved, setMoved] = useState<Camera | null>(null);
  const placed = useMemo(() => stations.flatMap((s) => (s.position ? [{ s, p: s.position }] : [])), [stations]);
  const fit = useMemo<Camera>(() => {
    const all = [...placed.map((x) => x.p), ...(ends ?? []), ...(me ? [me] : [])];
    if (!all.length || !width) return { lat: 20, lng: 78, zoom: 12 };
    const la = all.map((p) => p.lat), ln = all.map((p) => p.lng), a = Math.min(...la), b = Math.max(...la), c = Math.min(...ln), d = Math.max(...ln);
    const lat = (a + b) / 2, k = Math.cos((lat * Math.PI) / 180);
    return { lat, lng: (c + d) / 2, zoom: Math.min((width - 90) / Math.max((d - c) * k, 0.03), (height - 90 - topPad - bottomPad) / Math.max(b - a, 0.03)) };
  }, [placed, ends, me, width, height]);
  const mid = (height + topPad - bottomPad) / 2, cam = moved ?? fit, k = Math.cos((cam.lat * Math.PI) / 180), live = useRef(cam);
  live.current = cam;
  const xy = (p: Position) => ({ x: width / 2 + (p.lng - cam.lng) * k * cam.zoom, y: mid - (p.lat - cam.lat) * cam.zoom });
  const inside = (p: { x: number; y: number }, m = 20) => p.x > -m && p.x < width + m && p.y > -m && p.y < height + m;

  const from = useRef(cam);
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 8,
    onPanResponderGrant: () => { from.current = live.current; },
    onPanResponderMove: (_e, g) => { const c = from.current; setMoved({ ...c, lat: c.lat + g.dy / c.zoom, lng: c.lng - g.dx / (c.zoom * Math.cos((c.lat * Math.PI) / 180)) }); },
    onPanResponderTerminationRequest: () => false,
  })).current;
  const zoom = (f: number) => setMoved({ ...cam, zoom: Math.max(8, Math.min(20_000, cam.zoom * f)) });

  // Pins that would cover each other are joined into one with a number.
  const groups: { x: number; y: number; list: Station[] }[] = [];
  const stopIds = new Set(stops.map((s) => s.id));
  for (const { s, p } of [...placed].sort((a, b) => Number(stopIds.has(b.s.id)) - Number(stopIds.has(a.s.id)))) {
    const at = xy(p);
    if (!inside(at)) continue;
    const near = groups.find((g) => Math.abs(g.x - at.x) < PIN && Math.abs(g.y - at.y) < PIN);
    if (near) near.list.push(s); else groups.push({ ...at, list: [s] });
  }
  const names: { x: number; y: number; n: string }[] = [];
  for (const c of cities) {
    const at = xy(c);
    if (inside(at, 0) && !names.some((n) => Math.abs(n.x - at.x) < 84 && Math.abs(n.y - at.y) < 24)) names.push({ ...at, n: c.name });
  }
  const line = ends?.map(xy);

  return (
    <View style={{ height, borderRadius: flat ? 0 : 16, overflow: "hidden", backgroundColor: "#EEF1EF" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} {...pan.panHandlers}>
      {width > 0 && (
        <>
          <Svg width={width} height={height} style={{ position: "absolute" }}>
            {pretend && cam.zoom > 500 && <Streets {...cam} k={k} mid={mid} width={width} height={height} />}
            <Basemap lat={cam.lat} lng={cam.lng} zoom={cam.zoom} width={width} height={height} mid={mid} />
            {line && <Line x1={line[0]!.x} y1={line[0]!.y} x2={line[1]!.x} y2={line[1]!.y} stroke={color.muted} strokeWidth={4} strokeDasharray="2 9" strokeLinecap="round" />}
            {names.map((n) => <Circle key={n.n} cx={n.x} cy={n.y} r={4} fill={color.muted} />)}
            {line?.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={7} fill={color.ink} stroke="#fff" strokeWidth={2} />)}
            {me && <Circle cx={xy(me).x} cy={xy(me).y} r={8} fill="#2D7DF6" stroke="#fff" strokeWidth={3} />}
          </Svg>
          {groups.map((g) => {
            const s = g.list[0]!, many = g.list.length > 1, stop = stopIds.has(s.id), kw = topKw(s);
            return (
              <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={many ? `${g.list.length} stations here. Zoom in` : `${s.name}${kw ? `, ${kw} kilowatts` : ""}`}
                onPress={() => (many && cam.zoom < 15_000 ? setMoved({ lat: cam.lat - (g.y - mid) / cam.zoom, lng: cam.lng + (g.x - width / 2) / (cam.zoom * k), zoom: cam.zoom * 2.5 }) : onPress(s))}
                style={many ? { position: "absolute", left: g.x - 20, top: g.y - 20, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: color.green, borderWidth: 3, borderColor: "#fff" } : { position: "absolute", left: g.x - 22, top: g.y - 44, width: 44, height: 48, alignItems: "center", justifyContent: "flex-end" }}>
                {many ? <Text style={{ fontSize: 14, fontWeight: "700", color: "#fff" }}>{g.list.length}</Text> : <Pin size={stop ? 40 : 36} tone={freeOf(s)?.free === 0 || s.temporarilyClosed ? "#A35A00" : stop ? color.greenDark : color.green} />}
              </Pressable>
            );
          })}
          {names.map((n) => (
            <View key={n.n} pointerEvents="none" style={{ position: "absolute", left: n.x - 70, top: n.y + 14, width: 140, alignItems: "center" }}>
              <Text style={{ fontSize: 13, fontWeight: "600", color: color.ink, backgroundColor: "#ffffffe0", borderRadius: 6, paddingHorizontal: 6, overflow: "hidden" }}>{n.n}</Text>
            </View>
          ))}
          <View style={{ position: "absolute", right: 12, bottom: 12 + bottomPad, gap: 6 }}>
            <IconButton icon="add" label="Zoom in" bg="#fff" onPress={() => zoom(1.6)} /><IconButton icon="remove" label="Zoom out" bg="#fff" onPress={() => zoom(0.62)} />
            {onLocate && <IconButton icon="navigate-outline" label="Use my location" bg="#fff" onPress={onLocate} />}
            {moved && <IconButton icon="scan-outline" label="Show all" bg="#fff" onPress={() => setMoved(null)} />}
          </View>
          <Text pointerEvents="none" style={{ position: "absolute", left: 10, bottom: 10 + bottomPad, fontSize: 13, color: color.muted, backgroundColor: "#ffffffd9", borderRadius: 6, paddingHorizontal: 6 }}>{pretend && cam.zoom > 500 ? "Streets are made up" : "Main roads only"}</Text>
        </>
      )}
    </View>
  );
}
