import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { api } from "../../../../src/api";
import { Badge } from "../../../../src/art";
import { whenText } from "../../../../src/BookingCards";
import { Level } from "../../../../src/Level";
import { chargeMinutes, duration, isAc, kwh, paiseFor, rupees } from "../../../../src/logic";
import { useStore } from "../../../../src/store";
import { TestLabel } from "../../../../src/TestLabel";
import { Text } from "../../../../src/Text";
import { color, gap } from "../../../../src/theme";
import type { Booking, Slot } from "../../../../src/types";
import { Body, Button, Card, Chip, Heading, Loading, Problem, Row, Screen, Segments, Title } from "../../../../src/ui";
import { useLoad } from "../../../../src/useLoad";

const AMOUNTS = [100, 250, 500, 1000], MIN = 5000, MAX = 200_000;
/** The next seven dates in India, where the chargers are. */
const days = () => Array.from({ length: 7 }, (_, i) => new Date(Date.now() + 19_800_000 + i * 86_400_000).toISOString().slice(0, 10));
const dayText = (d: string, i: number) => `${i === 0 ? "Today, " : i === 1 ? "Tomorrow, " : ""}${new Date(`${d}T12:00`).toLocaleDateString("en-IN", { weekday: i > 1 ? "short" : undefined, day: "numeric", month: "short", year: "numeric" })}`;

export default function Book() {
  const p = useLocalSearchParams<{ network: string; station: string; connector: string }>(), router = useRouter(), { vehicle, battery, target, setBattery, setTarget } = useStore();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.chargeStation(p.network, p.station), [p.network, p.station]));
  const c = data?.station.connectors.find((x) => x.id === p.connector), [list] = useState(days), [day, setDay] = useState(0), [choose, setChoose] = useState(false);
  const [slots, setSlots] = useState<Slot[]>(), [slot, setSlot] = useState<string | null>(null), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false), [done, setDone] = useState<Booking>();
  const [rs, setRs] = useState(500), [by, setBy] = useState<"battery" | "amount">("battery"), canNow = c?.status === "free", now = slot === "now", booking = !!data?.network.test;
  const readSlots = useCallback(async () => {
    setSlots(undefined);
    try { setSlots((await api.slots(p.network, p.station, p.connector, list[day]!)).slots); } catch (e) { setSlots([]); setProblem(e instanceof Error ? e.message : "The times could not be loaded."); }
  }, [p.network, p.station, p.connector, day]);
  useEffect(() => { if (booking) void readSlots(); }, [booking, readSlots]);
  useEffect(() => { if (canNow) setSlot((s) => s ?? "now"); }, [canNow]);

  const known = !!vehicle?.batteryKwh, way = known ? by : "amount";
  const wh = !c ? 0 : way === "battery" ? Math.max(0, (vehicle!.batteryKwh! * 1000 * (target - battery)) / 100) : (rs * 10_000_000) / (c.paisePerKwh * 118);
  const hold = !c ? 0 : way === "battery" ? paiseFor(wh, c.paisePerKwh) : rs * 100, energy = c ? Math.round((hold * 100) / 118) : 0;
  const minutes = c && way === "battery" && target > battery ? chargeMinutes(vehicle!, c.kw, isAc(c.type), battery, target) : null;
  const trouble = way !== "battery" ? "" : target <= battery ? "Your battery is already at or above the target." : hold < MIN ? "This is below the ₹50 minimum. Raise the target, or choose By amount." : hold > MAX ? "This is above the ₹2,000 limit for one charge. Lower the target." : "";
  const confirm = async () => {
    if (!c || !slot || busy) return;
    if (now) return router.push({ pathname: "/pay", params: { network: p.network, station: p.station, connector: c.id, hold: String(hold) } });
    setBusy(true); setProblem("");
    try { setDone(await api.book({ network: p.network, stationId: p.station, connectorId: c.id, start: slot })); } catch (e) { setProblem(e instanceof Error ? e.message : "The booking was not made."); setSlot(null); void readSlots(); }
    setBusy(false);
  };

  if (done) return (
    <Screen footer={<><Button label="Done" onPress={() => router.dismissTo("/charging")} /><Button kind="second" label="Back to home" onPress={() => router.dismissTo("/")} /></>}>
      <TestLabel pretend={data!.network.pretend} />
      <View style={{ alignItems: "center", gap: 12, paddingVertical: 12 }}><View style={{ width: 78, height: 78, borderRadius: 39, backgroundColor: color.green, alignItems: "center", justifyContent: "center" }}><Ionicons name="checkmark" size={44} color="#fff" /></View><Title>Slot booked</Title><Body muted>{whenText(done.start)}</Body></View>
      <Card><Row a="Station" b={done.stationName} /><Row a="Charger" b={`${done.connectorLabel}, ${done.connectorType}, ${done.kw} kW`} /><Row a="Price before GST" b={`${rupees(done.paisePerKwh)} /kWh`} /></Card>
      <Body muted>The charger is kept for you for 15 minutes after this time. You pay when you start charging, not now. If the car before you is late, you may have to wait.</Body>
    </Screen>
  );
  const time = (key: string, main: string, sub: string | null, off: boolean, says: string) => {
    const on = slot === key;
    return <Pressable key={key} accessibilityRole="radio" aria-checked={on} aria-disabled={off} accessibilityLabel={says} disabled={off} onPress={() => { setSlot(key); setProblem(""); }} style={{ minHeight: 54, minWidth: 92, paddingHorizontal: 12, borderRadius: 13, borderWidth: on ? 2 : 1, borderColor: on ? color.green : color.line, backgroundColor: on ? color.mint : off ? color.card : color.bg, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 15, fontWeight: "600", color: off ? color.muted : color.ink, textDecorationLine: off ? "line-through" : "none" }}>{main}</Text>{sub && <Text style={{ fontSize: 12, color: on ? color.greenText : color.muted }}>{sub}</Text>}</Pressable>;
  };
  return (
    <Screen footer={c && <Button label={busy ? "Booking…" : !slot ? "Choose a time" : now ? "Confirm and Pay" : "Confirm Booking"} disabled={!slot || busy || (now && !!trouble)} onPress={confirm} />}>
      {loading && <Loading label="Checking the charger" />}
      {error && <Problem message={error} onRetry={reload} />}
      {data && !c && <Problem message="This charger is not available right now." />}
      {data && c && (
        <>
          <View style={{ flexDirection: "row", gap: 14, alignItems: "center", backgroundColor: color.card, borderRadius: 16, padding: 14 }}><Badge name={data.station.name} size={50} /><View style={{ flex: 1 }}><Text style={{ fontSize: 17, fontWeight: "700", color: color.ink }}>{data.station.name}</Text><Body muted>{data.station.address}</Body></View></View>
          {data.network.test && <TestLabel pretend={data.network.pretend} />}
          <View style={{ gap: 8 }}><Text style={{ fontSize: 15, color: color.ink }}>Selected Charger</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`${c.label}, ${c.type}, ${c.kw} kW. Change charger`} onPress={() => router.back()} style={box}><Text style={{ flex: 1, fontSize: 16, fontWeight: "600", color: color.ink }}>{c.id.length < 4 && /^[A-Z]/.test(c.id) ? c.id : c.label}, {isAc(c.type) ? "AC" : "DC Fast"} ({c.kw} kW, {c.type})</Text><Ionicons name="chevron-down" size={20} color={color.ink} /></Pressable></View>
          {booking && <View style={{ gap: 8 }}><Text style={{ fontSize: 15, color: color.ink }}>Select Date</Text>
            <Pressable accessibilityRole="button" aria-expanded={choose} accessibilityLabel={`${dayText(list[day]!, day)}. Change date`} onPress={() => setChoose(!choose)} style={box}><Text style={{ flex: 1, fontSize: 16, fontWeight: "600", color: color.ink }}>{dayText(list[day]!, day)}</Text><Ionicons name="calendar-outline" size={21} color={color.ink} /></Pressable>
            {choose && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{list.map((d, i) => <Chip key={d} label={i === 0 ? "Today" : new Date(`${d}T12:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric" })} on={i === day} onPress={() => { setDay(i); setChoose(false); setSlot(i === 0 && canNow ? "now" : null); }} />)}</View>}</View>}
          <View style={{ gap: 8 }}><Heading>Select Time Slot</Heading>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -gap }} contentContainerStyle={{ gap: 8, paddingHorizontal: gap }}>
              {day === 0 && time("now", "Now", canNow ? "Start after paying" : "In use", !canNow, canNow ? "Now, start after paying" : "Now, in use")}
              {slots?.map((s) => { const t = new Date(s.start).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).toUpperCase(); return time(s.start, t, null, !s.free, `${t}${s.free ? "" : ", taken"}`); })}
            </ScrollView>
            {booking && !slots && <Body muted>Loading times…</Body>}
          </View>
          {!!problem && <Problem message={problem} />}
          <Heading>How much?</Heading>
          {known && <Segments<"battery" | "amount"> items={[["battery", "By battery"], ["amount", "By amount"]]} value={by} onChange={setBy} />}
          {way === "battery" ? <Card><Level label="Battery now" value={battery} min={5} max={100} onChange={setBattery} /><Level label="Charge to" value={target} min={20} max={100} step={5} onChange={setTarget} />{!!trouble && <Text accessibilityRole="alert" style={{ color: color.amber, fontWeight: "600", fontSize: 15 }}>{trouble}</Text>}</Card>
            : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{AMOUNTS.map((a) => <Chip key={a} label={`₹${a.toLocaleString("en-IN")}`} on={rs === a} onPress={() => setRs(a)} />)}</View>}
          {!trouble && <Card><Text style={{ fontSize: 16, fontWeight: "700", color: color.ink }}>Estimated Details</Text>
            <Row a="Charging Price" b={`${rupees(c.paisePerKwh)} /kWh`} /><Row a={`Estimated Energy (${kwh(wh)} kWh)`} b={rupees(energy)} /><Row a="GST (18%)" b={rupees(hold - energy)} />{minutes !== null && <Row a="Charging time" b={`about ${duration(minutes)}`} />}
            <View style={{ height: 1, backgroundColor: color.line }} /><Row a="Total (Est.)" b={rupees(hold)} strong /></Card>}
          {slot && !now && <Body muted>Booking is free. You pay when you start charging.</Body>}
        </>
      )}
    </Screen>
  );
}
const box = { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54, borderRadius: 13, borderWidth: 1, borderColor: color.line, paddingHorizontal: 14, backgroundColor: color.bg } as const;
