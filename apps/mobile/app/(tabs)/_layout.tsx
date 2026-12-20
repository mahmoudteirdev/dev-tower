import { Tabs } from "expo-router";
import { c, type } from "../../src/theme";

/** Pulse, Projects, Vault and AI. */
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
      <Tabs.Screen name="vault" options={{ title: "Vault" }} />
      <Tabs.Screen name="ai" options={{ title: "AI" }} />
    </Tabs>
  );
}
