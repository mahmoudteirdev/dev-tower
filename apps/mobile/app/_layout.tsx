import "../global.css";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { usePalette } from "@/lib/palette";
import { SessionProvider, useSession } from "../src/session";

function Routes() {
  const { ready, session } = useSession();
  const palette = usePalette();
  if (!ready) return null;
  const paired = !!session;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.bg } }}>
      <Stack.Protected guard={paired} redirectTo="sign-in">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="alerts" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="leak/[project]" />
        <Stack.Screen name="incident/[project]" />
      </Stack.Protected>
      <Stack.Protected guard={!paired} redirectTo="(tabs)">
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="pair" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="auto" />
        <Routes />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
