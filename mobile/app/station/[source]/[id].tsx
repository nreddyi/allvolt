import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { api } from "../../../src/api";
import { ago, fits, status } from "../../../src/logic";
import { useStore } from "../../../src/store";
import { color } from "../../../src/theme";
import { Body, Button, Card, Credit, Heading, Loading, Problem, Screen, Title, toneColor } from "../../../src/ui";
import { useLoad } from "../../../src/useLoad";

export default function StationScreen() {
  const { source, id } = useLocalSearchParams<{ source: string; id: string }>();
  const { isFavourite, toggleFavourite, vehicle } = useStore();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.station(source, id), [source, id]));
  const fav = isFavourite({ source, id });
  const heart = () => (
    <Pressable accessibilityRole="button" accessibilityLabel={fav ? "Remove from saved" : "Save station"} accessibilityState={{ selected: fav }} onPress={() => toggleFavourite({ source, id })} style={s.heart}>
      <Ionicons name={fav ? "heart" : "heart-outline"} size={26} color={fav ? color.greenText : color.ink} />
    </Pressable>
  );
  const x = data?.station, st = x && status(x), url = x?.mapsUrl?.startsWith("https://") ? x.mapsUrl : null, fit = x ? fits(x, vehicle) : null;
  return (
    <Screen>
      <Stack.Screen options={{ headerRight: heart }} />
      {loading && <Loading label="Checking station" />}
      {error && <Problem message={error} onRetry={reload} />}
      {x && st && (
        <>
          <Title>{x.name}</Title>
          <Body muted>{x.address}</Body>
          <Text style={{ fontSize: 18, fontWeight: "700", color: toneColor[st.tone] }}>{st.text}{st.detail ? `, ${st.detail}` : ""}</Text>
          {fit !== null && <Body>{fit ? `Fits your ${vehicle!.name}` : `Does not fit your ${vehicle!.name}`}</Body>}
          <Card>
            <Heading>Connectors</Heading>
            {!x.connectors.length && <Body muted>No connector details are listed.</Body>}
            {x.connectors.map((c, i) => (
              <View key={i} style={s.line}>
                <View style={{ flex: 1 }}>
                  <Body>{c.type}{c.maxKw ? `, ${Math.round(c.maxKw * 10) / 10} kW` : ""}</Body>
                  {c.updatedAt && <Text style={s.small}>Updated {ago(c.updatedAt)}</Text>}
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={s.count}>{c.free === null ? `${c.total} listed` : `${c.free} of ${c.total} free`}</Text>
                  {!!c.outOfService && <Text style={[s.small, { color: color.amber }]}>{c.outOfService} not working</Text>}
                </View>
              </View>
            ))}
          </Card>
          {(x.reportedPrice || x.lastChecked) && (
            <Card>
              {x.reportedPrice && <Body>Price reported by users: {x.reportedPrice}</Body>}
              {x.lastChecked && <Body muted>Listing last checked {new Date(`${x.lastChecked}T12:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</Body>}
            </Card>
          )}
          {url && <Button icon="navigate" label={x.source === "google" ? "Open in Google Maps" : "Directions in Google Maps"} onPress={() => Linking.openURL(url)} />}
          <Button kind="second" label="Check again" onPress={reload} />
          <Credit info={data} />
          {!!x.credits.length && <Text style={s.small}>Also from {x.credits.join(", ")}</Text>}
        </>
      )}
    </Screen>
  );
}
const s = StyleSheet.create({
  heart: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  line: { flexDirection: "row", gap: 12, borderTopWidth: 1, borderTopColor: color.line, paddingTop: 10 },
  count: { fontSize: 16, fontWeight: "700", color: color.ink },
  small: { fontSize: 14, color: color.muted },
});
