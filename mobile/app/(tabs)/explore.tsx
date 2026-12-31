import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { applyFilters, bestMatch, type Filter } from "../../src/logic";
import { StationMap } from "../../src/StationMap";
import { useStore } from "../../src/store";
import { PretendMaps } from "../../src/TestLabel";
import { type InputRef, Text, TextInput } from "../../src/Text";
import { color, gap, lift } from "../../src/theme";
import type { Station } from "../../src/types";
import { Body, Button, Chip, Credit, IconButton, type IconName, Loading, Problem, StationRow } from "../../src/ui";
import { useNearby } from "../../src/useNearby";

const MORE: [Filter, string][] = [["ultra", "Ultra fast, 120 kW+"], ["ac", "AC"], ["fits", "Fits my car"]];

/** The map with search and filters over it, and the list of stations on a sheet below. */
export default function MapScreen() {
  const router = useRouter(), p = useLocalSearchParams<{ network?: string; free?: string; search?: string }>(), inset = useSafeAreaInsets(), high = useWindowDimensions().height;
  const { vehicle, battery, setLastPlace, lastPlace } = useStore(), near = useNearby(), box = useRef<InputRef>(null);
  const [place, setPlace] = useState(""), [on, setOn] = useState<Filter[]>([]), [nets, setNets] = useState<string[]>([]), [menu, setMenu] = useState<"" | "nets" | "more">(""), [shown, setShown] = useState(20);
  useEffect(() => { if (p.network) { setNets([p.network]); setOn([]); } if (p.free) setOn(["free"]); if (p.search) setTimeout(() => box.current?.focus(), 350); if (p.network || p.free || p.search) router.setParams({ network: undefined, free: undefined, search: undefined }); }, [p.network, p.free, p.search]);
  const go = () => { if (place.trim().length > 1) { setNets([]); setLastPlace(place.trim()); setPlace(""); } };
  const data = near.data, live = !!data?.live, all = data?.stations ?? [], use = on.filter((f) => f !== "free" || live);
  const names = [...all.reduce((m, s) => (s.operator ? m.set(s.operator, (m.get(s.operator) ?? 0) + 1) : m), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  const list = applyFilters(all, use, vehicle).filter((s) => !nets.length || (s.operator && nets.includes(s.operator))), best = bestMatch(list, vehicle), ordered = best ? [best, ...list.filter((s) => s !== best)] : list;
  const flip = <T,>(l: T[], x: T) => (l.includes(x) ? l.filter((y) => y !== x) : [...l, x]);
  const open = (s: Station) => router.push({ pathname: "/station/[source]/[id]", params: { source: s.source, id: s.id, ...(s.kmAway !== null && { away: String(s.kmAway) }) } });
  const drawable = all.some((s) => s.position), tall = Math.max(270, Math.round(high * 0.44));
  const pick = (label: string, sel: boolean, press: () => void, icon?: IconName) => (
    <Pressable key={label} accessibilityRole="button" aria-pressed={sel} onPress={press} style={{ flexDirection: "row", alignItems: "center", gap: 3, minHeight: 44, borderRadius: 12, paddingHorizontal: 10, backgroundColor: sel ? color.green : color.bg, ...lift }}>
      <Text style={{ fontSize: 13, fontWeight: "600", color: sel ? "#fff" : color.ink }}>{label}</Text>{icon && <Ionicons name={icon} size={15} color={sel ? "#fff" : color.ink} />}
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: color.bg }}>
      <View style={{ height: tall, backgroundColor: "#EEF1EF" }}>
        {drawable && <StationMap key={`${lastPlace}${near.me?.lat}`} flat pretend={data!.pretend} stations={list} me={near.me} height={tall} topPad={inset.top + 120} bottomPad={24} onPress={open} onLocate={near.byPhone} />}
        {!drawable && data && <View style={{ position: "absolute", left: 24, right: 24, bottom: 50 }}><Body muted>{live ? "Google's stations may only be drawn on a Google map, so they are listed below." : "Nothing to show on the map."}</Body></View>}
        <View pointerEvents="box-none" style={{ position: "absolute", top: inset.top + 12, left: 0, right: 0, gap: 10 }}>
          <View style={{ marginHorizontal: gap, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, borderRadius: 14, backgroundColor: color.bg, paddingLeft: 14, ...lift }}>
            <Ionicons name="search" size={20} color={color.muted} />
            <TextInput box={box} accessibilityLabel="Where do you want to charge?" value={place} onChangeText={setPlace} placeholder="City, station or company" placeholderTextColor={color.muted} returnKeyType="search" onSubmitEditing={go} maxLength={150} style={{ flex: 1, minWidth: 0, minHeight: 50, fontSize: 16, color: color.ink }} />
            {place.trim().length > 1 && <IconButton icon="arrow-forward" label="Search" bg="transparent" onPress={go} />}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingHorizontal: gap, paddingBottom: 8 }}>
            {pick(nets.length ? (nets.length === 1 ? nets[0]! : `${nets.length} networks`) : "All Networks", nets.length > 0, () => setMenu(menu === "nets" ? "" : "nets"), "chevron-down")}
            {live && pick("Available Now", on.includes("free"), () => setOn(flip(on, "free")))}
            {pick("DC Fast", on.includes("fast"), () => setOn(flip(on, "fast")))}
            <IconButton icon="options-outline" label="More filters" bg={color.bg} dot={MORE.some(([k]) => on.includes(k))} onPress={() => setMenu(menu === "more" ? "" : "more")} />
          </ScrollView>
        </View>
      </View>
      <View style={{ flex: 1, marginTop: -18, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: color.bg, overflow: "hidden" }}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: gap, gap: 12, width: "100%", maxWidth: 640, alignSelf: "center" }}>
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: color.line }} />
          {menu !== "" && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {menu === "nets" && <><Chip label="All networks" on={!nets.length} onPress={() => setNets([])} />{names.slice(0, 12).map((n) => <Chip key={n} label={n} on={nets.includes(n)} onPress={() => setNets(flip(nets, n))} />)}</>}
            {menu === "more" && MORE.filter(([k]) => k !== "fits" || vehicle).map(([k, l]) => <Chip key={k} label={l} on={on.includes(k)} onPress={() => setOn(flip(on, k))} />)}
          </View>}
          {data && <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: "700", color: color.ink }}>{list.length} charging station{list.length === 1 ? "" : "s"} {near.title}</Text>}
          {data?.pretend && <PretendMaps />}
          {near.busy && <Loading label="Finding chargers" />}
          {near.ask && !data && <Button label={`Show live stations near ${lastPlace}`} onPress={near.byPlace} />}
          {!!near.error && <Problem message={near.error} onRetry={near.byPlace} />}
          {!drawable && <Button kind="second" icon="locate" label="Use my location" onPress={near.byPhone} />}
          {data && !list.length && <Body muted>{use.length || nets.length ? "No stations match. Remove a filter." : "No charging stations were found here."}</Body>}
          <View>{ordered.slice(0, shown).map((s) => <StationRow key={s.id} best={s === best} station={s} vehicle={vehicle} battery={battery} onPress={() => open(s)} />)}</View>
          {list.length > shown && <Button kind="second" label="Show more" onPress={() => setShown(shown + 20)} />}
          {data && <><Button kind="second" icon="pricetags-outline" label="Compare prices" onPress={() => router.push("/compare")} /><Credit info={data} /></>}
        </ScrollView>
      </View>
    </View>
  );
}
