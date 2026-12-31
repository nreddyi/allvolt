import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { api } from "./api";
import { Badge } from "./art";
import { Text } from "./Text";
import { color, lift } from "./theme";
import type { Booking } from "./types";
import { Body, Button, Heading, Problem } from "./ui";

export const whenText = (iso: string) => {
  const d = new Date(iso), day = (x: Date) => x.toDateString(), t = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }), next = new Date(Date.now() + 86_400_000);
  return `${day(d) === day(new Date()) ? "Today" : day(d) === day(next) ? "Tomorrow" : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}, ${t}`;
};

/** The driver's bookings that are still to come. Shows nothing when there are none. */
export function BookingCards() {
  const router = useRouter(), [list, setList] = useState<Booking[]>([]), [error, setError] = useState(""), [sure, setSure] = useState("");
  useFocusEffect(useCallback(() => {
    let on = true;
    const look = () => { api.bookings().then((r) => { if (on) setList(r.bookings); }, () => {}); };
    look();
    const t = setInterval(look, 30_000);
    return () => { on = false; clearInterval(t); };
  }, []));
  if (!list.length) return null;
  const cancel = (id: string) => api.cancelBooking(id).then((r) => { setList(r.bookings); setSure(""); setError(""); }, (e) => setError(e.message));
  return (
    <View style={{ gap: 10 }}>
      <Heading>Your bookings</Heading>
      {!!error && <Problem message={error} />}
      {list.map((b) => (
        <View key={b.id} style={{ backgroundColor: color.bg, borderRadius: 16, borderWidth: 1, borderColor: color.line, padding: 14, gap: 12, ...lift }}>
          <View style={{ flexDirection: "row", gap: 12 }}><Badge name={b.stationName} size={44} /><View style={{ flex: 1 }}><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>{b.stationName}</Text><Body muted>{b.connectorLabel}, {b.connectorType}, {b.kw} kW</Body><Text style={{ fontSize: 15, fontWeight: "600", color: color.greenText }}>{whenText(b.start)}</Text></View></View>
          {sure === b.id
            ? <View style={{ flexDirection: "row", gap: 8 }}><View style={{ flex: 1 }}><Button kind="danger" label="Cancel it" onPress={() => cancel(b.id)} /></View><View style={{ flex: 1 }}><Button kind="second" label="Keep it" onPress={() => setSure("")} /></View></View>
            : <View style={{ flexDirection: "row", gap: 8 }}>
              {Date.parse(b.start) - Date.now() < 15 * 60_000 && <View style={{ flex: 1 }}><Button label="Start now" onPress={() => router.push({ pathname: "/book/[network]/[station]/[connector]", params: { network: b.network, station: b.stationId, connector: b.connectorId } })} /></View>}
              <View style={{ flex: 1 }}><Button kind="second" label="Cancel" onPress={() => setSure(b.id)} /></View>
            </View>}
        </View>
      ))}
    </View>
  );
}
