import { Tabs } from "expo-router";
import { tabs } from "../../src/Menu";
import { color } from "../../src/theme";

/** The menu itself is drawn in app/_layout.tsx, so it stays on inner screens too. */
export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.bg } }} tabBar={() => null}>
      {tabs.map(([name, , title]) => <Tabs.Screen key={name} name={name} options={{ title }} />)}
    </Tabs>
  );
}
