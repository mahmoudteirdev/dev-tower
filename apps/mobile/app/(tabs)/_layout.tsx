import { Tabs } from "expo-router";
import { c, type } from "../../src/theme";

/** Pulse and Projects for now; Vault and AI come with the next step. */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: c.bg },
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.line, height: 48 + 8 },
        tabBarItemStyle: { minHeight: 48 },
        tabBarIconStyle: { display: "none" },
        tabBarLabelStyle: { ...type.label, fontSize: 13 },
        tabBarActiveTintColor: c["beacon-ink"],
        tabBarInactiveTintColor: c["ink-muted"],
        tabBarLabelPosition: "beside-icon",
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Pulse" }} />
      <Tabs.Screen name="projects" options={{ title: "Projects" }} />
    </Tabs>
  );
}
