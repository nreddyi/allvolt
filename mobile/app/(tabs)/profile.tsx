import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { api } from "../../src/api";
import { useStore } from "../../src/store";
import type { Me } from "../../src/types";
import { Body, Button, Card, Field, Heading, MenuRow, Problem, Screen, Title } from "../../src/ui";
import { useNotices } from "../../src/useNotices";

export default function Profile() {
  const router = useRouter(), { name, setName, vehicle, favourites } = useStore(), { unread } = useNotices();
  return (
    <Screen top>
      <Title>Profile</Title>
      <Field label="Your name, shown on the home screen" value={name} onChangeText={setName} placeholder="Add your name" autoComplete="name" maxLength={40} />
      <Account />
      <View>
        <MenuRow icon="car-sport-outline" label="EV garage" note={vehicle?.name} onPress={() => router.push("/garage")} />
        <MenuRow icon="heart-outline" label="Saved stations" note={favourites.length ? String(favourites.length) : undefined} onPress={() => router.push("/saved")} />
        <MenuRow icon="swap-vertical-outline" label="Trip Planner" onPress={() => router.push("/trip")} />
        <MenuRow icon="pricetags-outline" label="Price Comparison" onPress={() => router.push("/compare")} />
        <MenuRow icon="list-outline" label="Charging history" onPress={() => router.push("/activity")} />
        <MenuRow icon="notifications-outline" label="Notifications" note={unread ? "New" : undefined} onPress={() => router.push("/notifications")} />
        <MenuRow icon="help-circle-outline" label="Help and support" onPress={() => router.push("/help")} />
      </View>
      <Body muted>Your cars and saved stations stay on this device.</Body>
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
