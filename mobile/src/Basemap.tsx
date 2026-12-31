import { memo, useMemo } from "react";
import { G, Path } from "react-native-svg";
import data from "./basemap.json";

/** Main roads, rivers and coast from Natural Earth (public domain). Points are thousandths of a degree, each after the first as a step. No borders are drawn. */
interface Shape { box: [number, number, number, number]; d: string }
function read(list: number[][], close = false): Shape[] {
  return list.map((a) => {
    let x = a[0]!, y = a[1]!, d = `M${x} ${-y}`;
    const box: Shape["box"] = [x, y, x, y];
    for (let i = 2; i < a.length; i += 2) {
      x += a[i]!; y += a[i + 1]!; d += `L${x} ${-y}`;
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    }
    return { box, d: close ? `${d}Z` : d };
  });
}
const main = read(data.main), other = read(data.other), rivers = read(data.rivers), lakes = read(data.lakes, true), sea = [...read(data.sea, true), ...read(data.islands, true)].map((s) => s.d).join("");

/** Only shapes near the view are drawn, and they are chosen again only when the view has moved a good way. */
export const Basemap = memo(function Basemap({ lat, lng, zoom, width, height, mid = height / 2 }: { mid?: number; lat: number; lng: number; zoom: number; width: number; height: number }) {
  const k = Math.cos((lat * Math.PI) / 180), step = Math.max(width, height) / zoom, size = 2 ** Math.ceil(Math.log2(step)), cx = Math.round(lng / size) * size, cy = Math.round(lat / size) * size;
  const near = useMemo(() => {
    const r = size * 1500, [x, y] = [cx * 1000, cy * 1000], pick = (l: Shape[]) => l.filter((s) => s.box[2] > x - r && s.box[0] < x + r && s.box[3] > y - r && s.box[1] < y + r).map((s) => s.d).join("");
    return { main: pick(main), other: size < 24 ? pick(other) : "", rivers: pick(rivers), lakes: pick(lakes) };
  }, [cx, cy, size]);
  const s = zoom / 1000;
  return (
    <G transform={`translate(${width / 2} ${mid}) scale(${s * k} ${s}) translate(${-lng * 1000} ${lat * 1000})`} fill="none" strokeLinejoin="round" strokeLinecap="round">
      <Path d={sea} fill="#BFDFF2" fillRule="evenodd" /><Path d={near.lakes} fill="#BFDFF2" />
      <Path d={near.rivers} stroke="#BFDFF2" strokeWidth={1.6 / s} />
      <Path d={near.other} stroke="#FFFFFF" strokeWidth={1.5 / s} /><Path d={near.main} stroke="#DDB458" strokeWidth={5.4 / s} /><Path d={near.main} stroke="#FBE3A0" strokeWidth={3.6 / s} />
    </G>
  );
});
