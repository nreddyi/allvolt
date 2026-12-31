import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useStore } from "../src/store";
import { Body, Button, Chip, Field, Problem, Screen } from "../src/ui";

const TYPES = ["CCS2", "Type 2", "CHAdeMO", "GB/T"];

export default function VehicleForm() {
  const { id } = useLocalSearchParams<{ id?: string }>(), router = useRouter(), { vehicles, addVehicle, updateVehicle } = useStore(), old = vehicles.find((v) => v.id === id);
  const [name, setName] = useState(old?.name ?? ""), [range, setRange] = useState(old ? String(old.rangeKm) : ""), [con, setCon] = useState(old?.connectors ?? ["CCS2", "Type 2"]), [error, setError] = useState("");
  const [cap, setCap] = useState(String(old?.batteryKwh ?? "")), [dc, setDc] = useState(String(old?.dcKw ?? "")), [ac, setAc] = useState(String(old?.acKw ?? ""));
  const save = () => {
    const km = Number(range), extra = [cap, dc, ac].map((t) => (t.trim() ? Number(t.replace(",", ".")) : null));
    if (!name.trim()) return setError("Enter the make and model.");
    if (!(km >= 20 && km <= 1500)) return setError("Enter a range between 20 and 1500 km.");
    if (!extra.every((n) => n === null || (n >= 1 && n <= 1000))) return setError("Battery size and charging speeds must be numbers above 1, or left empty.");
    if (!con.length) return setError("Choose at least one connector.");
    const v = { name: name.trim().slice(0, 40), rangeKm: Math.round(km), connectors: con, batteryKwh: extra[0]!, dcKw: extra[1]!, acKw: extra[2]! };
    if (old) updateVehicle({ ...v, id: old.id }); else addVehicle(v);
    if (router.canGoBack()) router.back(); else router.replace("/garage");
  };
  return (
    <Screen>
      <Stack.Screen options={{ title: old ? "Edit vehicle" : "Add a vehicle" }} />
      <Field label="Make and model" value={name} onChangeText={setName} maxLength={40} />
      <Field label="Range on a full battery, in km" value={range} onChangeText={setRange} keyboardType="number-pad" maxLength={4} />
      <Body muted>Use the distance you really get, not the figure in the brochure.</Body>
      <Body>Connectors your car can use</Body>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{TYPES.map((t) => <Chip key={t} label={t} on={con.includes(t)} onPress={() => setCon(con.includes(t) ? con.filter((x) => x !== t) : [...con, t])} />)}</View>
      <Body>For charging time and cost, if you know them</Body>
      <Field label="Battery size, in kWh" value={cap} onChangeText={setCap} keyboardType="decimal-pad" maxLength={5} />
      <Field label="Fastest DC charging, in kW" value={dc} onChangeText={setDc} keyboardType="decimal-pad" maxLength={5} />
      <Field label="Fastest AC charging, in kW" value={ac} onChangeText={setAc} keyboardType="decimal-pad" maxLength={5} />
      {!!error && <Problem message={error} />}
      <Button label="Save vehicle" onPress={save} />
    </Screen>
  );
}
