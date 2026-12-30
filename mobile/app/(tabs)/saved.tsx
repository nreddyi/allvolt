import { useRouter } from "expo-router";
import { useCallback } from "react";
import { View } from "react-native";
import { api } from "../../src/api";
import { type Favourite, useStore } from "../../src/store";
import { Body, Button, Credit, Loading, Problem, Screen, StationRow, Title } from "../../src/ui";
import { useLoad } from "../../src/useLoad";

export default function Saved() {
  const { favourites, ready } = useStore(), router = useRouter();
  return (
    <Screen top>
      <Title>Saved stations</Title>
      {!ready ? <Loading label="Loading" /> : favourites.length ? favourites.map((f) => <Item key={`${f.source}/${f.id}`} f={f} />) : (
        <><Body muted>Tap the heart on a station to keep it here.</Body><Button label="Find a charger" onPress={() => router.push("/explore")} /></>
      )}
    </Screen>
  );
}

/** Loaded fresh each time, so the status is current and nothing from Google is stored. */
function Item({ f }: { f: Favourite }) {
  const { vehicle, battery, toggleFavourite } = useStore(), router = useRouter();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.station(f.source, f.id), [f.source, f.id]));
  if (loading) return <Loading label="Checking station" />;
  if (error || !data) return <View style={{ gap: 8 }}><Problem message={error ?? ""} onRetry={reload} /><Button kind="danger" label="Remove from saved" onPress={() => toggleFavourite(f)} /></View>;
  return (
    <View style={{ gap: 6 }}>
      <StationRow station={data.station} vehicle={vehicle} battery={battery} onPress={() => router.push({ pathname: "/station/[source]/[id]", params: { source: f.source, id: f.id } })} />
      <Credit info={{ ...data, notice: null }} />
    </View>
  );
}
