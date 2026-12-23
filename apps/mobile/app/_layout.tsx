import "../global.css";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider, useSession } from "../src/session";
import { c } from "../src/theme";

function Routes() {
  const { ready, session } = useSession();
  if (!ready) return null;
  const paired = !!session;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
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
        <StatusBar style="light" />
        <Routes />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
