import { useRouter } from "expo-router";
import { Body, Button, Card, Heading, Screen, Title } from "../../src/ui";
import { useStore } from "../../src/store";

export default function Profile() {
  const router = useRouter(), { vehicles, mainVehicle, setMainVehicle, removeVehicle } = useStore();
  return (
    <Screen top>
      <Title>EV garage</Title>
      {!vehicles.length && <Body muted>No vehicles yet. Add one to see which chargers fit it.</Body>}
      {vehicles.map((v) => (
        <Card key={v.id}>
          <Heading>{v.name}</Heading>
          <Body muted>{v.connectors.join(", ")}. About {v.rangeKm} km on a full battery.</Body>
          {v.id === mainVehicle ? <Body>Your main vehicle</Body> : <Button kind="second" label="Make main vehicle" onPress={() => setMainVehicle(v.id)} />}
          <Button kind="danger" label="Remove" onPress={() => removeVehicle(v.id)} />
        </Card>
      ))}
      <Button label="Add a vehicle" onPress={() => router.push("/vehicle")} />
      <Body muted>Vehicles and saved stations stay on this device. There are no accounts yet.</Body>
    </Screen>
  );
}
