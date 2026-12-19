import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { call } from "./api";

/**
 * Registers this phone for push. Returns why it couldn't, or null when it's on.
 * Pushes never carry key names or values; the server decides what to send.
 */
export async function registerPush(api: string, token: string): Promise<string | null> {
  if (Platform.OS === "web" || !Device.isDevice) return "Push needs the app on a real phone.";
  const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return "Push needs an EAS project for this app. Run eas init, then turn it on here.";
  const perm = await Notifications.requestPermissionsAsync();
  if (!perm.granted) return "Notifications are off for Dev Tower. Turn them on in the phone's settings.";
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await call(api, "/api/mobile/push", { token, body: { pushToken: data } });
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : "Couldn't turn on push.";
  }
}
