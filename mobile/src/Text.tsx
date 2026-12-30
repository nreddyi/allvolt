import { StyleSheet, Text as RNText, TextInput as RNInput, type TextInputProps, type TextProps } from "react-native";

export { Lexend_400Regular, Lexend_600SemiBold, Lexend_700Bold } from "@expo-google-fonts/lexend";

/** Phones need the exact font file for each weight, so weights are turned into font names here. */
export function font(weight: unknown): string {
  const w = weight === "bold" ? 700 : Number(weight) || 400;
  return w >= 700 ? "Lexend_700Bold" : w >= 500 ? "Lexend_600SemiBold" : "Lexend_400Regular";
}
export function Text({ style, ...p }: TextProps) {
  return <RNText {...p} style={[style, { fontFamily: font(StyleSheet.flatten(style)?.fontWeight), fontWeight: "normal" }]} />;
}
export function TextInput({ style, ...p }: TextInputProps) {
  return <RNInput {...p} style={[style, { fontFamily: font(400) }]} />;
}
