import { useRouter } from "expo-router";
import { View } from "react-native";
import { Car } from "../src/art";
import { Level } from "../src/Level";
import { useStore } from "../src/store";
import { color } from "../src/theme";
import { Body, Button, Heading, Row, Screen } from "../src/ui";

export default function Garage() {
  const router = useRouter(), { vehicles, mainVehicle, setMainVehicle, removeVehicle, battery, setBattery } = useStore();
  return (
    <Screen>
      {!vehicles.length && <><Car level={60} id="none" /><Body muted>No vehicles yet. Add one to see which chargers fit it, your battery on arrival and where to stop.</Body></>}
      {vehicles.map((v) => {
        const main = v.id === mainVehicle;
        return (
          <View key={v.id} style={{ backgroundColor: color.card, borderRadius: 16, padding: 16, gap: 10, borderWidth: 2, borderColor: main ? color.green : color.card }}>
            <Car level={main ? battery : 0} id={`car${v.id}`} />
            <Heading>{v.name}</Heading>
            {main && <Level label="Battery now" value={battery} min={5} max={100} onChange={setBattery} />}
            <Row a="Battery size" b={v.batteryKwh ? `${v.batteryKwh} kWh` : "Not added"} />
            <Row a="Fastest charge" b={[v.dcKw && `${v.dcKw} kW DC`, v.acKw && `${v.acKw} kW AC`].filter(Boolean).join(", ") || "Not added"} />
            <Row a="Connectors" b={v.connectors.join(", ")} />
            <Row a="Range, full battery" b={`about ${v.rangeKm} km`} />
            {main ? <Body>Your main vehicle</Body> : <Button kind="second" label="Make main vehicle" onPress={() => setMainVehicle(v.id)} />}
            <Button kind="second" label="Edit" onPress={() => router.push({ pathname: "/vehicle", params: { id: v.id } })} />
            <Button kind="danger" label="Remove" onPress={() => removeVehicle(v.id)} />
          </View>
        );
      })}
      <Button label="Add a vehicle" onPress={() => router.push("/vehicle")} />
    </Screen>
  );
}
