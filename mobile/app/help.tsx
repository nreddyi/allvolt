import { useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { api } from "../src/api";
import { Body, Button, Card, Field, Heading, Loading, Problem, Screen } from "../src/ui";
import { useLoad } from "../src/useLoad";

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
