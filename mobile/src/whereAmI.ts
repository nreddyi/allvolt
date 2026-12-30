import * as Location from "expo-location";
import type { Position } from "./types";

/** The phone's position, or a sentence that says why not. */
export async function whereAmI(): Promise<Position | string> {
  try {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return "Location is turned off for Allvolt. Allow it in your phone's settings, or type a place name.";
    const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return { lat: coords.latitude, lng: coords.longitude };
  } catch { return "Your location could not be found. Type a place name instead."; }
}
export const MY_LOCATION = "My location";
