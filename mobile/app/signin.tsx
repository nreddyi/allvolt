import { useRouter } from "expo-router";
import { useState } from "react";
import { api } from "../src/api";
import { Body, Button, Field, Problem, Screen } from "../src/ui";

export default function SignIn() {
  const router = useRouter();
  const [phone, setPhone] = useState(""), [code, setCode] = useState(""), [sentBy, setSentBy] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async (job: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await job(); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); } finally { setBusy(false); }
  };
  const send = () => run(async () => { setSentBy((await api.sendCode(phone)).sentBy); setCode(""); });
  const verify = () => run(async () => { await api.verify(phone, code); if (router.canGoBack()) router.back(); else router.replace("/profile"); });
  return (
    <Screen>
      {sentBy === null ? (
        <>
          <Body>Sign in to keep your charges when you change phones.</Body>
          <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" maxLength={16} onSubmitEditing={send} />
          {!!error && <Problem message={error} />}
          <Button label={busy ? "Sending…" : "Send code"} disabled={busy} onPress={send} />
        </>
      ) : (
        <>
          <Body>{sentBy === "sms" ? `We sent a 6-digit code to ${phone}.` : "Test mode: no SMS is sent. The code is in the server's terminal window."}</Body>
          <Field label="6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" maxLength={6} onSubmitEditing={verify} />
          {!!error && <Problem message={error} />}
          <Button label={busy ? "Checking…" : "Sign in"} disabled={busy || code.length !== 6} onPress={verify} />
          <Button kind="second" label="Change number or send again" disabled={busy} onPress={() => { setSentBy(null); setError(""); }} />
        </>
      )}
    </Screen>
  );
}
