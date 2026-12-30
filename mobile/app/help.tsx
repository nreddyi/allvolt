import { useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../src/api";
import { Body, Button, Card, Field, Heading, Loading, Problem, Screen } from "../src/ui";
import { useLoad } from "../src/useLoad";

const FAQ = [
  ["The charger did not start", "You are not charged for a failed start, and the hold is released. Check that the plug is fully in, then try again or pick another charger."],
  ["My cable is stuck", "Stop the charge in the app, unlock the car, then pull the plug straight out. If it stays locked, call the number printed on the charger."],
  ["I was charged the wrong amount", "Open the charge in Activity and compare the kWh with the reading on the charger. Then send us a message from that charge."],
  ["Why can I not start some chargers here?", "Most companies on the map do not let other apps start a charge yet. For those, use the company's own app."],
] as const;

function Question({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 28 }}>
        <View style={{ flex: 1 }}><Body>{q}</Body></View><Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} />
      </Pressable>
      {open && <Body muted>{a}</Body>}
    </Card>
  );
}

export default function Help() {
  const { session } = useLocalSearchParams<{ session?: string }>();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.tickets(), []));
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [problem, setProblem] = useState(""), [sent, setSent] = useState(false);
  const send = async () => {
    setBusy(true);
    setProblem("");
    try { await api.askForHelp(text, session); setText(""); setSent(true); reload(); }
    catch (e) { setProblem(e instanceof Error ? e.message : "Your message was not sent."); }
    finally { setBusy(false); }
  };
  return (
    <Screen>
      {!session && FAQ.map(([q, a]) => <Question key={q} q={q} a={a} />)}
      <Body>{session ? "Tell us what went wrong. We can see which charge this is about." : "Tell us what you need help with."}</Body>
      <Field label="Your message" value={text} onChangeText={(t) => { setText(t); setSent(false); }} maxLength={1000} multiline />
      {!!problem && <Problem message={problem} />}
      {sent && <Body>Sent. The answer will appear here.</Body>}
      <Button label={busy ? "Sending…" : "Send"} disabled={busy || text.trim().length < 5} onPress={send} />
      {loading && <Loading label="Loading your requests" />}
      {error && <Problem message={error} onRetry={reload} />}
      {!!data?.tickets.length && <Heading>Your requests</Heading>}
      {data?.tickets.map((t) => (
        <Card key={t.id}>
          <Body muted>{new Date(t.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}{t.station ? `, ${t.station}` : ""}</Body>
          <Body>{t.message}</Body>
          <Body muted>{t.reply ? `Answer: ${t.reply}` : t.status === "open" ? "Waiting for an answer" : "Closed"}</Body>
        </Card>
      ))}
    </Screen>
  );
}
