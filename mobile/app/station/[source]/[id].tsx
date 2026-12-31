import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, Pressable, Share, View } from "react-native";
import { api } from "../../../src/api";
import { Badge, StationArt } from "../../../src/art";
import { ago, driveMinutes, duration, fits, freeOf, isAc, reportedRate, status } from "../../../src/logic";
import { useStore } from "../../../src/store";
import { PretendMaps } from "../../../src/TestLabel";
import { Text } from "../../../src/Text";
import { color, gap, lift } from "../../../src/theme";
import { Body, Button, Card, Credit, type IconName, Loading, Pill, Problem, Rating, Row, Screen, toneColor } from "../../../src/ui";
import { useLoad } from "../../../src/useLoad";

type Tab = "chargers" | "prices" | "reviews" | "info";
const TABS: [Tab, string][] = [["chargers", "Chargers"], ["prices", "Prices"], ["reviews", "Reviews"], ["info", "Info"]];

export default function StationScreen() {
  const { source, id, away } = useLocalSearchParams<{ source: string; id: string; away?: string }>(), router = useRouter(), [tab, setTab] = useState<Tab>("chargers");
  const { isFavourite, toggleFavourite, vehicle } = useStore();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.station(source, id), [source, id]));
  const fav = isFavourite({ source, id }), x = data?.station, made = !!data?.pretend, st = x && status(x), url = x?.mapsUrl?.startsWith("https://") ? x.mapsUrl : null, fit = x ? fits(x, vehicle) : null, free = x ? freeOf(x) : null, rate = x ? reportedRate(x) : null;
  const tool = (icon: IconName, label: string, press: () => void, on?: boolean) => <Pressable accessibilityRole="button" accessibilityLabel={label} aria-pressed={on} onPress={press} style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}><Ionicons name={icon} size={23} color={on ? color.green : color.ink} /></Pressable>;
  const right = () => <View style={{ flexDirection: "row" }}>{x && !made && tool("share-outline", "Share station", () => { Share.share({ message: [x.name, x.address, url].filter(Boolean).join("\n") }).catch(() => {}); })}{tool(fav ? "heart" : "heart-outline", fav ? "Remove from saved" : "Save station", () => toggleFavourite({ source, id }), fav)}</View>;
  const near = (what: string) => (x?.position && !made ? () => Linking.openURL(`https://www.google.com/maps/search/${what}/@${x.position!.lat},${x.position!.lng},15z`) : undefined);
  const extras: [IconName, string, (() => void)?][] = x ? [
    ...(x.facilities.open24 !== null ? [["time-outline", x.facilities.open24 ? "24/7 Open" : "Set hours"] as [IconName, string]] : []),
    ...(x.facilities.parking ? [["car-outline", "Parking"] as [IconName, string]] : []), ...(x.facilities.restroom ? [["man-outline", "Restroom"] as [IconName, string]] : []),
    ...(near("restaurants") ? [["restaurant-outline", "Food nearby", near("restaurants")], ["cafe-outline", "Cafes nearby", near("cafes")]] as [IconName, string, () => void][] : []),
  ] : [];
  const footer = !x ? undefined : made
    ? <Button label="Book a Charging Slot" disabled={x.temporarilyClosed} onPress={() => router.push({ pathname: "/charge/[network]/[station]", params: { network: "test", station: x.id } })} />
    : url ? <Button icon="navigate" label={x.source === "google" ? "Open in Google Maps" : "Directions in Google Maps"} onPress={() => Linking.openURL(url)} /> : undefined;
  return (
    <Screen footer={footer}>
      <Stack.Screen options={{ headerRight: right }} />
      {loading && <Loading label="Checking station" />}
      {error && <Problem message={error} onRetry={reload} />}
      {x && st && (
        <>
          <View style={{ aspectRatio: 390 / 180, borderRadius: 16, overflow: "hidden" }}><StationArt wide /><Text style={{ position: "absolute", right: 10, bottom: 10, fontSize: 12, color: "#fff", backgroundColor: "#0B120Dcc", borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3, overflow: "hidden" }}>Drawing, not a photo</Text></View>
          {made && <PretendMaps />}
          <View style={{ gap: 6 }}>
            <Text accessibilityRole="header" style={{ fontSize: 23, lineHeight: 29, fontWeight: "700", color: color.ink }}>{x.name}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <Rating station={x} />
              {x.operator && <View style={{ flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: color.card, borderRadius: 10, paddingVertical: 5, paddingHorizontal: 8 }}><Badge name={x.operator} size={22} /><Text style={{ fontSize: 14, fontWeight: "600", color: color.ink }}>{x.operator}</Text></View>}
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", gap: 8 }}><Ionicons name="location-outline" size={19} color={color.green} /><View style={{ flex: 1 }}><Body>{x.address}</Body></View></View>
            {away && <View style={{ flexDirection: "row", gap: 8 }}><Ionicons name="car-outline" size={19} color={color.green} /><Body>{away} km, about {duration(driveMinutes(Number(away)))} drive</Body></View>}
            {fit !== null && <Text style={{ fontSize: 15, fontWeight: "600", color: fit ? color.greenText : color.amber }}>{fit ? `Fits your ${vehicle!.name}` : `Does not fit your ${vehicle!.name}`}</Text>}
          </View>
          {extras.length > 0 && <View style={{ flexDirection: "row", gap: 8 }}>
            {extras.map(([icon, label, go]) => <Pressable key={label} accessibilityRole={go ? "button" : undefined} disabled={!go} onPress={go} style={{ flex: 1, maxWidth: 92, alignItems: "center", gap: 6 }}><View style={{ width: 50, height: 50, borderRadius: 14, backgroundColor: color.card, alignItems: "center", justifyContent: "center" }}><Ionicons name={icon} size={24} color={color.green} /></View><Text style={{ fontSize: 13, lineHeight: 17, textAlign: "center", color: color.ink }}>{label}</Text></Pressable>)}
          </View>}
          <View accessibilityRole="tablist" style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: color.line }}>
            {TABS.map(([k, label]) => <Pressable key={k} accessibilityRole="tab" aria-selected={k === tab} onPress={() => setTab(k)} style={{ flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", borderBottomWidth: 3, borderBottomColor: k === tab ? color.green : "transparent" }}><Text style={{ fontSize: 15, fontWeight: k === tab ? "700" : "400", color: k === tab ? color.greenText : color.ink }}>{label}</Text></Pressable>)}
          </View>
          {tab === "chargers" && (
            <>
              <Text style={{ fontSize: 16, fontWeight: "700", color: free ? color.ink : toneColor[st.tone] }}>{free ? `${free.free} of ${free.total} chargers available` : st.text}{st.detail ? <Text style={{ fontSize: 14, color: color.muted }}>, {st.detail}</Text> : null}</Text>
              {!x.connectors.length && <Body muted>The chargers here are not listed.</Body>}
              {x.connectors.map((c, i) => (
                <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 14, borderWidth: 1, borderColor: color.line, padding: 12, backgroundColor: color.bg, ...lift }}>
                  <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: color.mint, alignItems: "center", justifyContent: "center" }}><Ionicons name="flash" size={22} color={color.green} /></View>
                  <View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{isAc(c.type) ? "AC Charger" : c.type === "Other" ? "Charger" : "DC Fast Charger"} ({c.total})</Text><Body muted>{[c.maxKw && `${Math.round(c.maxKw * 10) / 10} kW`, c.type !== "Other" && c.type].filter(Boolean).join(", ")}{c.outOfService ? `, ${c.outOfService} not working` : ""}</Body></View>
                  <Pill tone={c.free === null ? "none" : c.free ? "good" : "warn"} text={c.free === null ? "Not shared" : c.free ? `${c.free} available` : "All in use"} />
                </View>
              ))}
              {!made && <Card><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>Booking and charging here</Text><Body muted>{x.operator ?? "This company"} does not let EV ONE book or start charges yet. Use the company's own app or the instructions on the charger.</Body>
                {x.operator && <Button kind="second" icon="search" label={`Find the ${x.operator} app`} onPress={() => Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(`${x.operator} EV charging app`)}`)} />}
                <Button kind="second" icon="flash-outline" label="Try a pretend charge" onPress={() => router.dismissTo("/charging")} /></Card>}
            </>
          )}
          {tab === "prices" && (rate !== null ? <Card>
            {made ? x.connectors.map((c, i) => <Row key={i} a={`${c.type}, ${c.maxKw} kW`} b={`₹${(isAc(c.type) ? rate - 3 : rate).toFixed(2)} /kWh`} />) : <Row a="Price reported by users" b={`₹${rate} /kWh`} />}
            <Body muted>{made ? "Before 18% GST. Made up for testing." : "Reported by users, so it may be out of date."}</Body><Button kind="second" icon="pricetags-outline" label="Compare prices" onPress={() => router.push("/compare")} /></Card>
            : <Body muted>{x.reportedPrice ? `Users reported: ${x.reportedPrice}` : "No price has been shared for this station."}</Body>)}
          {tab === "reviews" && (x.rating !== null ? <Card><Rating station={x} /><Body muted>{made ? "This rating is made up for testing. There are no written reviews." : "Written reviews are on Google Maps."}</Body>{url && !made && <Button kind="second" label="Read reviews on Google Maps" onPress={() => Linking.openURL(url)} />}</Card> : <Body muted>There are no ratings for this station in this list.</Body>)}
          {tab === "info" && <Card>
            {x.temporarilyClosed && <Body>This station is temporarily closed.</Body>}
            {x.lastChecked && <Body>Listing last checked {new Date(`${x.lastChecked}T12:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</Body>}
            {x.connectors.map((c, i) => (c.updatedAt ? <Body key={i} muted>{c.type}, {c.maxKw} kW: updated {ago(c.updatedAt)}</Body> : null))}
            <Credit info={data!} />{!!x.credits.length && <Body muted>Also from {x.credits.join(", ")}</Body>}<Button kind="second" icon="refresh" label="Check again" onPress={reload} />
          </Card>}
          {tab !== "info" && <Credit info={data!} />}
          <View style={{ height: gap / 2 }} />
        </>
      )}
    </Screen>
  );
}
