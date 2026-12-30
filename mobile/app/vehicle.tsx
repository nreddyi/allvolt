import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useStore } from "../src/store";
import { Body, Button, Chip, Field, Problem, Screen } from "../src/ui";

const TYPES = ["CCS2", "Type 2", "CHAdeMO", "GB/T"];

export default function AddVehicle() {
  const router = useRouter(), { addVehicle } = useStore();
  const [name, setName] = useState(""), [range, setRange] = useState(""), [con, setCon] = useState(["CCS2", "Type 2"]), [error, setError] = useState("");
  const save = () => {
    const km = Number(range);
    if (!name.trim()) return setError("Enter the make and model.");
    if (!(km >= 20 && km <= 1500)) return setError("Enter a range between 20 and 1500 km.");
    if (!con.length) return setError("Choose at least one connector.");
    addVehicle({ name: name.trim().slice(0, 40), rangeKm: Math.round(km), connectors: con });
    if (router.canGoBack()) router.back(); else router.replace("/profile");
  };
  return (
    <Screen>
      <Field label="Make and model" value={name} onChangeText={setName} maxLength={40} />
      <Field label="Range on a full battery, in km" value={range} onChangeText={setRange} keyboardType="number-pad" maxLength={4} />
      <Body muted>Use the distance you really get, not the figure in the brochure.</Body>
      <Body>Connectors your car can use</Body>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {TYPES.map((t) => <Chip key={t} label={t} on={con.includes(t)} onPress={() => setCon(con.includes(t) ? con.filter((x) => x !== t) : [...con, t])} />)}
      </View>
      {!!error && <Problem message={error} />}
      <Button label="Save vehicle" onPress={save} />
    </Screen>
  );
}
