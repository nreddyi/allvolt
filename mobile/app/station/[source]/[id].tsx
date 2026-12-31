import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { api } from "../../../src/api";
import { Badge } from "../../../src/art";
import { Bays } from "../../../src/Bays";
import { ago, fits, status, topKw } from "../../../src/logic";
import { useStore } from "../../../src/store";
import { PretendMaps } from "../../../src/TestLabel";
import { Text } from "../../../src/Text";
import { color } from "../../../src/theme";
import { Body, Button, Card, Credit, Facts, Heading, Loading, Problem, Screen, Title, toneColor } from "../../../src/ui";
import { useLoad } from "../../../src/useLoad";

export default function StationScreen() {
  const { source, id, away } = useLocalSearchParams<{ source: string; id: string; away?: string }>();
  const router = useRouter(), [at, setAt] = useState<number>();
  const { isFavourite, toggleFavourite, vehicle } = useStore();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.station(source, id), [source, id]));
  const fav = isFavourite({ source, id });
  const heart = () => (
    <Pressable accessibilityRole="button" accessibilityLabel={fav ? "Remove from saved" : "Save station"} accessibilityState={{ selected: fav }} onPress={() => toggleFavourite({ source, id })} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={fav ? "heart" : "heart-outline"} size={26} color={fav ? color.greenText : color.ink} />
    </Pressable>
  );
  const x = data?.station, st = x && status(x), url = x?.mapsUrl?.startsWith("https://") ? x.mapsUrl : null, fit = x ? fits(x, vehicle) : null;
  const free = x?.connectors.some((c) => c.free !== null) ? x.connectors.reduce((n, c) => n + (c.free ?? 0), 0) : null, points = x?.connectors.reduce((n, c) => n + c.total, 0) ?? 0, kw = x ? topKw(x) : null;
  return (
    <Screen>
      <Stack.Screen options={{ headerRight: heart }} />
      {loading && <Loading label="Checking station" />}
      {error && <Problem message={error} onRetry={reload} />}
      {x && st && (
        <>
          {data!.pretend && <PretendMaps />}
          <View style={{ flexDirection: "row", gap: 12 }}>
            {x.operator && <Badge name={x.operator} size={46} />}
            <View style={{ flex: 1, gap: 4 }}><Title>{x.name}</Title><Body muted>{[x.operator, x.address].filter(Boolean).join(". ")}</Body></View>
          </View>
          {!!x.connectors.length && <Bays chosen={at === undefined ? null : String(at)} onChoose={(k) => setAt(Number(k))} items={x.connectors.map((c, i) => ({ key: String(i), kw: c.maxKw, type: `${c.type}${c.total > 1 ? `, ${c.total} points` : ""}`, note: c.free === null ? "Status not shared" : c.free ? `${c.free} free` : "In use", state: c.free === null ? "unknown" : c.free ? "free" : "busy" }))} />}
          {at !== undefined && x.connectors[at] && (() => {
            const c = x.connectors[at]!;
            return <Card><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{c.type}{c.maxKw ? `, ${Math.round(c.maxKw * 10) / 10} kW` : ""}</Text><Body muted>{[vehicle && c.type !== "Other" ? (vehicle.connectors.includes(c.type) ? `Fits your ${vehicle.name}.` : `Does not fit your ${vehicle.name}.`) : "", c.free === null ? "Whether it is free is not shared." : "", "It cannot be reserved or started from Allvolt yet."].filter(Boolean).join(" ")}</Body></Card>;
          })()}
          <Card>
            <Heading>Starting a charge here</Heading>
            <Body muted>{data!.pretend ? "This station is made up, so it cannot be started. You can try a pretend charge instead." : `${x.operator ?? "This company"} does not let Allvolt start charges yet. Use the company's own app or the instructions on the charger.`}</Body>
            {x.operator && <Button kind="second" icon="search" label={`Find the ${x.operator} app`} onPress={() => Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(`${x.operator} EV charging app`)}`)} />}
            <Button kind="second" icon="flash-outline" label="Try a pretend charge" onPress={() => router.dismissTo("/charging")} />
          </Card>
          <Facts items={[...(away ? [[`${away} km`, "away"] as [string, string]] : []), [kw ? `${Math.round(kw * 10) / 10} kW` : "–", "fastest"], free === null ? [String(points || "–"), "charging points"] : [`${free} of ${points}`, "free"]]} />
          <Text style={{ fontSize: 17, fontWeight: "600", color: toneColor[st.tone] }}>{st.text}{st.detail ? `, ${st.detail}` : ""}</Text>
          {fit !== null && <Text style={{ fontSize: 16, fontWeight: "600", color: fit ? color.greenText : color.amber }}>{fit ? `Fits your ${vehicle!.name}` : `Does not fit your ${vehicle!.name}`}</Text>}
          {x.connectors.some((c) => c.updatedAt || c.outOfService) && (
            <Card><Heading>Connector updates</Heading>{x.connectors.map((c, i) => (c.updatedAt || c.outOfService ? <Body key={i} muted>{c.type}{c.maxKw ? `, ${Math.round(c.maxKw * 10) / 10} kW` : ""}. {[c.updatedAt && `Updated ${ago(c.updatedAt)}`, c.outOfService && `${c.outOfService} not working`].filter(Boolean).join(". ")}</Body> : null))}</Card>
          )}
          {(x.reportedPrice || x.lastChecked) && (
            <Card>
              {x.reportedPrice && <Body>Price reported by users: {x.reportedPrice}</Body>}
              {x.lastChecked && <Body muted>Listing last checked {new Date(`${x.lastChecked}T12:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</Body>}
            </Card>
          )}
          {url && <Button icon="navigate" label={x.source === "google" ? "Open in Google Maps" : "Directions in Google Maps"} onPress={() => Linking.openURL(url)} />}
          {x.position && !data!.pretend && <Button kind="second" icon="restaurant-outline" label="Food and rest stops nearby" onPress={() => Linking.openURL(`https://www.google.com/maps/search/restaurants/@${x.position!.lat},${x.position!.lng},15z`)} />}
          <Button kind="second" label="Check again" onPress={reload} />
          <Credit info={data} />
          {!!x.credits.length && <Body muted>Also from {x.credits.join(", ")}</Body>}
        </>
      )}
    </Screen>
  );
}
