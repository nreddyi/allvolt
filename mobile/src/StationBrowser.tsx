import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Badge } from "./art";
import { applyFilters, bestMatch, type Filter, FILTERS } from "./logic";
import { StationMap } from "./StationMap";
import { useStore } from "./store";
import { PretendMaps } from "./TestLabel";
import { Text } from "./Text";
import { color, gap } from "./theme";
import type { Position, SearchResult, Station } from "./types";
import { Body, Button, Chip, Credit, Segments, StationRow } from "./ui";

/** Results with filters, as a map or a list. Used for every search. */
export function StationBrowser({ data, title, me, start = "list", limit = 20, compact }: { data: SearchResult; title: string; me?: Position | null; start?: "map" | "list"; limit?: number; compact?: boolean }) {
  const router = useRouter(), { vehicle, battery } = useStore();
  const [on, setOn] = useState<Filter[]>([]), [ops, setOps] = useState<string[]>([]), [view, setView] = useState(start), [shown, setShown] = useState(limit);
  const drawable = data.stations.some((s) => s.position);
  const count = new Map<string, number>();
  for (const s of data.stations) if (s.operator) count.set(s.operator, (count.get(s.operator) ?? 0) + 1);
  const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n]) => n);
  const list = applyFilters(data.stations, on, vehicle).filter((s) => !ops.length || (s.operator && ops.includes(s.operator)));
  const best = bestMatch(list, vehicle), ordered = best ? [best, ...list.filter((s) => s !== best)] : list;
  const flip = <T,>(all: T[], x: T) => (all.includes(x) ? all.filter((y) => y !== x) : [...all, x]);
  const open = (s: Station) => router.push({ pathname: "/station/[source]/[id]", params: { source: s.source, id: s.id, ...(s.kmAway !== null && { away: String(s.kmAway) }) } });
  const strip = { flexGrow: 0, marginHorizontal: -gap }, inner = { gap: 8, paddingHorizontal: gap };
  return (
    <>
      {data.pretend && <PretendMaps />}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={strip} contentContainerStyle={inner}>
        <Chip label="All chargers" on={!on.length} onPress={() => setOn([])} />
        {FILTERS.filter(([k]) => (k !== "free" || data.live) && (k !== "fits" || vehicle)).map(([k, label]) => <Chip key={k} label={label} on={on.includes(k)} onPress={() => setOn(flip(on, k))} />)}
      </ScrollView>
      {top.length > 1 && !compact && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={strip} contentContainerStyle={inner}>
          {top.map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: ops.includes(n) }} onPress={() => setOps(flip(ops, n))}
              style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingLeft: 7, paddingRight: 13, borderRadius: 10, borderWidth: 1, borderColor: ops.includes(n) ? color.green : color.line, backgroundColor: ops.includes(n) ? color.mint : color.bg }}>
              <Badge name={n} size={28} /><Text style={{ fontSize: 14, color: color.ink }}>{n}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {drawable && !compact && <Segments<"map" | "list"> items={[["map", "Map"], ["list", "List"]]} value={view} onChange={setView} />}
      <Body><Text style={{ fontWeight: "700" }}>{list.length} station{list.length === 1 ? "" : "s"}</Text> {title}</Body>
      {drawable && (view === "map" || compact) && <StationMap pretend={data.pretend} stations={list} ends={data.ends} me={me} height={compact ? 240 : 430} onPress={open} />}
      {!drawable && data.live && !compact && <Body muted>Google's stations may only be drawn on a Google map, so they are shown as a list.</Body>}
      {!list.length && <Body muted>{on.length || ops.length ? "No stations match. Remove a filter." : "No charging stations were found here."}</Body>}
      {(view === "list" || compact || !drawable) && (
        <View>{ordered.slice(0, shown).map((s) => <StationRow best={s === best} key={`${s.source}/${s.id}`} station={s} vehicle={vehicle} battery={battery} onPress={() => open(s)} />)}</View>
      )}
      {(view === "list" || !drawable) && !compact && list.length > shown && <Button kind="second" label="Show more" onPress={() => setShown(shown + 20)} />}
      <Credit info={data} />
    </>
  );
}
