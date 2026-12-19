import { router } from "expo-router";
import { View } from "react-native";
import { c } from "../src/theme";
import { Button, Screen, T } from "../src/ui";

export default function SignIn() {
  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, justifyContent: "center", gap: 12 }}>
        <T.Label style={{ color: c["beacon-ink"] }}>Dev Tower</T.Label>
        <T.Title>Sign in</T.Title>
        <T.Muted>Use the Passkey you enrolled on the web. Passwords aren't accepted.</T.Muted>
        <View style={{ gap: 8, marginTop: 12 }}>
          <Button label="Sign in with Passkey" disabled />
          <T.Muted>Passkey sign-in on the phone needs the app's own domain and a development build. For now, pair this phone with the code on the web.</T.Muted>
        </View>
        <Button label="Scan pairing QR" variant="secondary" onPress={() => router.push("/pair")} />
      </View>
    </Screen>
  );
}
