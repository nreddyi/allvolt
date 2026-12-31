import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { ago } from "../src/logic";
import { useStore } from "../src/store";
import { Text } from "../src/Text";
import { color } from "../src/theme";
import { Body, Loading, Problem, Screen } from "../src/ui";
import { useNotices } from "../src/useNotices";

export default function Notifications() {
  const router = useRouter(), { seenAt, markSeen } = useStore(), { list, loaded, error, again } = useNotices(), [before] = useState(seenAt);
  useEffect(() => { if (loaded) markSeen(); }, [loaded, list.length]);
  return (
    <Screen>
      {!loaded && !error && <Loading label="Loading" />}
      {!!error && <Problem message={error} onRetry={again} />}
      {loaded && !list.length && <Body muted>Nothing yet. Finished charges, free chargers you asked about and answers from support appear here.</Body>}
      <View>
        {list.map((n) => (
          <Pressable key={n.id} accessibilityRole="button" disabled={!n.session} onPress={() => n.session && router.push({ pathname: "/session/[id]", params: { id: n.session } })} style={{ flexDirection: "row", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: color.line }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 7, backgroundColor: n.at > before ? color.green : color.line }} />
            <View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{n.title}</Text><Body muted>{n.text}</Body></View>
            <Text style={{ fontSize: 14, color: color.muted }}>{ago(n.at)}</Text>
          </Pressable>
        ))}
      </View>
      <Body muted>Alerts show while the app is open. Phone notifications are not set up yet.</Body>
    </Screen>
  );
}
