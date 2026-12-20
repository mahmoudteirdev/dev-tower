import { p256 } from "@noble/curves/nist.js";
import * as Crypto from "expo-crypto";
import * as Device from "expo-device";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Secrets on the phone (the device token and the device key) live in the
 * Keychain / Keystore. Expo web, used only for testing, falls back to localStorage.
 */
export const secrets = {
  get: (k: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.getItem(k) ?? null) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.setItem(k, v)) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.removeItem(k)) : SecureStore.deleteItemAsync(k)),
};

const KEY = "dt.deviceKey";
const PUB = "dt.devicePub";
/** "1" when the private key can only be read after Face ID / fingerprint. */
const GUARDED = "dt.deviceKey.auth";
/** DER header of a P-256 SubjectPublicKeyInfo, followed by the 65-byte uncompressed point. */
const SPKI_P256 = [0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00];

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
const spki = (sk: Uint8Array) => toB64(Uint8Array.from([...SPKI_P256, ...p256.getPublicKey(sk, false)]));

/**
 * This phone's key, made once at pairing. Returns the public half as SPKI base64.
 * The private half is stored so that only Face ID / fingerprint can read it, where the phone allows that.
 */
export async function devicePublicKey() {
  const pub = await secrets.get(PUB);
  if (pub) return pub;
  // Paired before the public half was kept apart: that key was stored without Face ID.
  const old = await secrets.get(KEY);
  if (old) {
    await secrets.set(PUB, spki(fromB64(old)));
    return spki(fromB64(old));
  }
  const sk = p256.utils.randomSecretKey(Crypto.getRandomBytes(48));
  if (Platform.OS !== "web" && SecureStore.canUseBiometricAuthentication()) {
    await SecureStore.setItemAsync(KEY, toB64(sk), { requireAuthentication: true, authenticationPrompt: "Save this phone's key" });
    await secrets.set(GUARDED, "1");
  } else {
    await secrets.set(KEY, toB64(sk));
  }
  await secrets.set(PUB, spki(sk));
  return spki(sk);
}

export const forgetDeviceKey = () => Promise.all([secrets.del(KEY), secrets.del(PUB), secrets.del(GUARDED)]);

/**
 * Sign a server challenge with this phone's key. Face ID unlocks the key (or, for a key
 * stored without it, is asked first). Null when the person cancels.
 */
export async function signChallenge(challenge: string, prompt: string) {
  const guarded = (await secrets.get(GUARDED)) === "1";
  if (!guarded && !(await confirmWithDevice(prompt))) return null;
  let sk: string | null;
  try {
    sk = guarded ? await SecureStore.getItemAsync(KEY, { requireAuthentication: true, authenticationPrompt: prompt }) : await secrets.get(KEY);
  } catch {
    return null;
  }
  if (!sk) throw new Error("This phone's key is missing. Unpair it in Settings and pair it again.");
  return toB64(p256.sign(new TextEncoder().encode(challenge), fromB64(sk)));
}

/** "iPhone 15 Pro"; shown in Settings › Security on the web. */
export function deviceName() {
  return (Device.modelName ?? Device.deviceName ?? (Platform.OS === "web" ? "Web browser" : "Phone")).slice(0, 60);
}

/** How this phone confirms it's you: Face ID / fingerprint, the device passcode, or nothing (Expo web). */
export async function unlockMethod(): Promise<{ biometric: boolean; label: string } | null> {
  if (Platform.OS === "web") return null;
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) return null;
  if (level === LocalAuthentication.SecurityLevel.SECRET) return { biometric: false, label: "passcode" };
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
  return { biometric: true, label: face ? (Platform.OS === "ios" ? "Face ID" : "Face unlock") : Platform.OS === "ios" ? "Touch ID" : "Fingerprint" };
}

/** Ask for Face ID (or the passcode). True when there's nothing to ask on this device. */
export async function confirmWithDevice(prompt: string) {
  if (!(await unlockMethod())) return true;
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: prompt });
  return r.success;
}
