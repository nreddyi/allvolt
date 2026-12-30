import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Button, Problem } from "./ui";

export function NearMe() {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const find = async () => {
    setBusy(true);
    setError("");
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) return setError("Location is turned off for Allvolt. Allow it in your phone's settings, or search by place name.");
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      router.push({ pathname: "/results", params: { lat: String(coords.latitude), lng: String(coords.longitude) } });
    } catch {
      setError("Your location could not be found. Search by place name instead.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button kind="second" icon="locate" label={busy ? "Finding you…" : "Use my location"} disabled={busy} onPress={find} />
      {!!error && <Problem message={error} />}
    </>
  );
}
