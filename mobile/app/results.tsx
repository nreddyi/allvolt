import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { api } from "../src/api";
import { applyFilters, duration, type Filter } from "../src/logic";
import { useStore } from "../src/store";
import { Body, Button, Chip, Credit, Heading, Loading, Problem, Screen, StationRow } from "../src/ui";
import { useLoad } from "../src/useLoad";

export default function Results() {
  const p = useLocalSearchParams<{ from?: string; to?: string; place?: string; lat?: string; lng?: string }>();
  const router = useRouter(), { vehicle, battery } = useStore();
  const [on, setOn] = useState<Filter[]>([]), [shown, setShown] = useState(30);
  const { data, error, loading, reload } = useLoad(useCallback(() => {
    if (p.from && p.to) return api.between(p.from, p.to);
    if (p.lat && p.lng) return api.nearMe(Number(p.lat), Number(p.lng));
    return api.near(p.place ?? "");
  }, [p.from, p.to, p.place, p.lat, p.lng]));
  const title = p.from && p.to ? `${p.from} to ${p.to}` : p.place ? `Near ${p.place}` : "Near you";
  const options: [Filter, string][] = [...(data?.live ? [["free", "Free now"] as [Filter, string]] : []), ["fast", "50 kW or more"], ...(vehicle ? [["fits", "Fits my car"] as [Filter, string]] : [])];
  const list = data ? applyFilters(data.stations, on, vehicle) : [];
  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      {loading && <Loading label="Finding chargers" />}
      {error && <Problem message={error} onRetry={reload} />}
      {data && (
        <>
          <Heading>{list.length} station{list.length === 1 ? "" : "s"}{data.distanceKm !== undefined ? ` in ${Math.round(data.distanceKm)} km` : ""}</Heading>
          {!!data.driveMinutes && <Body muted>{duration(data.driveMinutes)} driving without stops</Body>}
          <Credit info={data} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {options.map(([k, label]) => <Chip key={k} label={label} on={on.includes(k)} onPress={() => setOn(on.includes(k) ? on.filter((x) => x !== k) : [...on, k])} />)}
          </View>
          {!list.length && <Body muted>{on.length ? "No stations match. Remove a filter." : "No charging stations were found here."}</Body>}
          <View>
            {list.slice(0, shown).map((s) => (
              <StationRow key={`${s.source}/${s.id}`} station={s} vehicle={vehicle} battery={battery}
                onPress={() => router.push({ pathname: "/station/[source]/[id]", params: { source: s.source, id: s.id } })} />
            ))}
          </View>
          {list.length > shown && <Button kind="second" label="Show more" onPress={() => setShown(shown + 30)} />}
        </>
      )}
    </Screen>
  );
}
