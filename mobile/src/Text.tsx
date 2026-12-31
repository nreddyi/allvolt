import type { ComponentRef, Ref } from "react";
import { StyleSheet, Text as RNText, TextInput as RNInput, type TextInputProps, type TextProps } from "react-native";

export type InputRef = ComponentRef<typeof RNInput>;
export { Inter_400Regular, Inter_600SemiBold, Inter_700Bold, Inter_900Black_Italic } from "@expo-google-fonts/inter";

/** Phones need the exact font file for each weight, so weights are turned into font names here. */
export function font(weight: unknown): string {
  const w = weight === "bold" ? 700 : Number(weight) || 400;
  return w >= 700 ? "Inter_700Bold" : w >= 500 ? "Inter_600SemiBold" : "Inter_400Regular";
}
export function Text({ style, ...p }: TextProps) {
  return <RNText {...p} style={[style, { fontFamily: font(StyleSheet.flatten(style)?.fontWeight), fontWeight: "normal" }]} />;
}
/** The brand name's own heavy italic. */
export const BrandText = ({ size, children }: { size: number; children: string }) => (
  <RNText style={{ fontFamily: "Inter_900Black_Italic", fontSize: size, lineHeight: size * 1.2, letterSpacing: -size * 0.045, color: "#0B120D" }}>{children}</RNText>
);
export function TextInput({ style, box, ...p }: TextInputProps & { box?: Ref<InputRef> }) {
  return <RNInput ref={box} {...p} style={[style, { fontFamily: font(400) }]} />;
}
