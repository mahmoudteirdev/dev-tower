import { Tabs } from "expo-router";
import type { Icon } from "phosphor-react-native";
import { AirTrafficControlIcon } from "phosphor-react-native/src/icons/AirTrafficControl";
import { ChatTextIcon } from "phosphor-react-native/src/icons/ChatText";
import { LockKeyIcon } from "phosphor-react-native/src/icons/LockKey";
import { RowsIcon } from "phosphor-react-native/src/icons/Rows";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePalette } from "@/lib/palette";

const icon = (As: Icon) =>
  function TabIcon({ color, focused }: { color: unknown; focused: boolean }) {
    return <As color={color as string} size={24} weight={focused ? "fill" : "regular"} />;
  };

/** Pulse, Projects, Vault and Copilot. */
export default function TabsLayout() {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: palette.bg },
        tabBarStyle: { backgroundColor: palette.surface, borderTopColor: palette.line, height: 60 + insets.bottom },
        tabBarLabelStyle: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette["ink-muted"],
        tabBarLabelPosition: "below-icon",
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Pulse", tabBarIcon: icon(AirTrafficControlIcon) }} />
      <Tabs.Screen name="projects" options={{ title: "Projects", tabBarIcon: icon(RowsIcon) }} />
      <Tabs.Screen name="vault" options={{ title: "Vault", tabBarIcon: icon(LockKeyIcon) }} />
      <Tabs.Screen name="ai" options={{ title: "Copilot", tabBarIcon: icon(ChatTextIcon) }} />
    </Tabs>
  );
}
