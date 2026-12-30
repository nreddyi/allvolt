import { useRouter } from "expo-router";
import { useState } from "react";
import { NearMe } from "../../src/NearMe";
import { Button, Field, Screen, Title } from "../../src/ui";

export default function Explore() {
  const router = useRouter(), [place, setPlace] = useState("");
  const ok = place.trim().length > 1;
  const go = () => ok && router.push({ pathname: "/results", params: { place: place.trim() } });
  return (
    <Screen top>
      <Title>Where do you want to charge?</Title>
      <Field label="Area, city or address" value={place} onChangeText={setPlace} placeholder="Madhapur, Hyderabad" returnKeyType="search" onSubmitEditing={go} />
      <Button label="Find chargers" onPress={go} disabled={!ok} />
      <NearMe />
    </Screen>
  );
}
