import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "./api";
import { useStore } from "./store";
import { Text } from "./Text";
import { color } from "./theme";

/** While the app is open, checks chargers the driver asked about and tells them when one is free. */
export function FreeWatcher() {
  const { watching, watch, addNotice } = useStore(), top = useSafeAreaInsets().top, [say, setSay] = useState("");
  const keys = watching.join("|");
  useEffect(() => {
    if (!keys) return;
    let live = true;
    const look = async () => {
      const r = await api.networks().catch(() => null);
      if (!live || !r) return;
      for (const key of keys.split("|")) {
        const [n, s, c] = key.split("/").map(decodeURIComponent), st = r.networks.find((x) => x.id === n)?.stations.find((x) => x.id === s), k = st?.connectors.find((x) => x.id === c);
        if (st && k?.status === "free") {
          watch(key, false);
          const text = `${st.name}, ${k.label} is free now.`;
          addNotice({ title: "Charger is free", text });
          setSay(text);
        }
      }
    };
    void look();
    const t = setInterval(look, 5000);
    return () => { live = false; clearInterval(t); };
  }, [keys]);
  useEffect(() => { if (!say) return; const t = setTimeout(() => setSay(""), 7000); return () => clearTimeout(t); }, [say]);
  if (!say) return null;
  return (
    <View style={{ position: "absolute", top: top + 8, left: 16, right: 16, alignItems: "center" }}>
      <Pressable accessibilityRole="alert" onPress={() => setSay("")} style={{ backgroundColor: color.ink, borderRadius: 16, padding: 16, width: "100%", maxWidth: 520 }}><Text style={{ color: "#fff", fontSize: 15, fontWeight: "600" }}>{say}</Text></Pressable>
    </View>
  );
}
