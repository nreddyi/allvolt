import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Nearby } from "../../src/Nearby";
import { useStore } from "../../src/store";
import { Button, Field, IconButton, Screen, Title } from "../../src/ui";

export default function Explore() {
  const router = useRouter(), { setLastPlace } = useStore(), [place, setPlace] = useState("");
  const go = () => { if (place.trim().length > 1) { setLastPlace(place.trim()); setPlace(""); } };
  return (
    <Screen top>
      <Title>Explore</Title>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        <View style={{ flex: 1 }}><Field label="Where do you want to charge?" value={place} onChangeText={setPlace} placeholder="City, station or company" returnKeyType="search" onSubmitEditing={go} /></View>
        <View style={{ paddingBottom: 3 }}><IconButton icon="search" label="Search" onPress={go} /></View>
      </View>
      <Button kind="second" icon="swap-vertical" label="Between two places" onPress={() => router.push("/")} />
      <Nearby />
    </Screen>
  );
}
