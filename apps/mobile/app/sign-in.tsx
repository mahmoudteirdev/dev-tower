import { router } from "expo-router";
import { QrCodeIcon } from "phosphor-react-native/src/icons/QrCode";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";

export default function SignIn() {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1 justify-center gap-8 bg-bg px-4" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <View className="gap-3">
        <Text variant="title">Sign in to Dev Tower</Text>
        <Text>On the web, open Settings › Security, choose Pair a phone and show the code. Then scan it here.</Text>
        <Button className="mt-2" onPress={() => router.push("/pair")}>
          <Icon as={QrCodeIcon} />
          <Text>Scan the pairing code</Text>
        </Button>
      </View>
      <View className="gap-3">
        <Button variant="outline" disabled>
          <Text>Sign in with Passkey</Text>
        </Button>
        <Text variant="muted">Passkeys don’t work on the phone yet: they need the app’s own domain and a development build.</Text>
      </View>
    </View>
  );
}
