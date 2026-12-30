import { useRouter } from "expo-router";
import { Body, Button, Card, Heading, Screen, Title } from "../../src/ui";

export default function Charging() {
  const router = useRouter();
  return (
    <Screen top>
      <Title>Charging</Title>
      <Card>
        <Heading>Not available yet</Heading>
        <Body>Starting, paying for and stopping a charge from Allvolt needs an agreement with each charging network. None is connected yet.</Body>
        <Body muted>For now, find a charger here and start it with that network's own app.</Body>
      </Card>
      <Button label="Find a charger" onPress={() => router.push("/explore")} />
    </Screen>
  );
}
