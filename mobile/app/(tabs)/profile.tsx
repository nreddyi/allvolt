import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { api } from "../../src/api";
import { useStore } from "../../src/store";
import type { Me } from "../../src/types";
import { Body, Button, Card, Heading, Problem, Screen, Title } from "../../src/ui";

export default function Profile() {
  const router = useRouter(), { vehicles, mainVehicle, setMainVehicle, removeVehicle } = useStore();
  return (
    <Screen top>
      <Title>Profile</Title>
      <Account />
      <Button kind="second" icon="stats-chart-outline" label="Activity" onPress={() => router.push("/activity")} />
      <Button kind="second" icon="help-circle-outline" label="Help" onPress={() => router.push("/help")} />
      <Heading>EV garage</Heading>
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
      <Body muted>Vehicles and saved stations stay on this device.</Body>
    </Screen>
  );
}

function Account() {
  const router = useRouter();
  const [me, setMe] = useState<Me>(), [error, setError] = useState(""), [sure, setSure] = useState(false);
  const run = useCallback((job: () => Promise<Me>) => { setError(""); job().then((m) => { setMe(m); setSure(false); }, (e) => setError(e instanceof Error ? e.message : "Something went wrong.")); }, []);
  useFocusEffect(useCallback(() => run(api.me), [run]));
  return (
    <Card>
      {!!error && <Problem message={error} onRetry={() => run(api.me)} />}
      {me && !me.signedIn && <><Body>You are not signed in. Your charges are kept for this phone only.</Body>{me.codeBy && <Button label="Sign in" onPress={() => router.push("/signin")} />}</>}
      {me?.signedIn && (
        <>
          <Heading>{me.phone}</Heading>
          <Button kind="second" label="Sign out" onPress={() => run(api.signOut)} />
          {sure
            ? <><Body>Delete your account? Your number is removed and you lose your history. This cannot be undone.</Body><Button kind="danger" label="Delete my account" onPress={() => run(api.deleteAccount)} /><Button kind="second" label="Keep my account" onPress={() => setSure(false)} /></>
            : <Button kind="danger" label="Delete account" onPress={() => setSure(true)} />}
        </>
      )}
    </Card>
  );
}
