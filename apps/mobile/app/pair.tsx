import { CameraView, useCameraPermissions } from "expo-camera";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { Button } from "@/components/ui/button";
import { CodeField, Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { ApiError, call, parsePairLink } from "../src/api";
import { confirmWithDevice, deviceName, devicePublicKey, unlockMethod } from "../src/device";
import { registerPush } from "../src/push";
import { useSession } from "../src/session";

type Link = { code: string; api: string };
type Preview = { email: string; name: string; expiresIn: number };
type Step = "scan" | "enter" | "confirm" | "done" | "blocked" | "expired";

const canScan = Platform.OS !== "web";

const TITLE = {
  scan: "Scan the pairing code",
  enter: "Type the pairing code",
  confirm: "Pair this phone?",
  expired: "That code expired",
  blocked: "Finish setup on the web first",
  done: "This phone is paired",
} as const;

export default function Pair() {
  const { signIn } = useSession();
  const params = useLocalSearchParams<{ code?: string; api?: string }>();
  const [step, setStep] = useState<Step>(canScan ? "scan" : "enter");
  const [link, setLink] = useState<Link | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [left, setLeft] = useState(0);
  const [api, setApi] = useState(process.env.EXPO_PUBLIC_DT_API_URL ?? "");
  const [code, setCode] = useState("");
  const [totp, setTotp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState<Awaited<ReturnType<typeof unlockMethod>>>(null);
  const [paired, setPaired] = useState<{ token: string; api: string; push: string | null } | null>(null);
  const scanned = useRef(false);

  useEffect(() => {
    void unlockMethod().then(setMethod);
  }, []);

  const fail = useCallback((e: unknown, back: Step) => {
    if (e instanceof ApiError && e.code === "PAIR_EXPIRED") return setStep("expired");
    if (e instanceof ApiError && e.code === "PAIR_BLOCKED") return setStep("blocked");
    setError(e instanceof Error ? e.message : "Something went wrong.");
    setStep(back);
  }, []);

  const open = useCallback(
    async (l: Link) => {
      setBusy(true);
      setError(null);
      try {
        const p = await call<Preview>(l.api, "/api/mobile/pair/preview", { body: { code: l.code } });
        setLink(l);
        setPreview(p);
        setLeft(p.expiresIn);
        setTotp("");
        setStep("confirm");
      } catch (e) {
        fail(e, canScan ? "scan" : "enter");
      } finally {
        setBusy(false);
        scanned.current = false;
      }
    },
    [fail],
  );

  // devtower://pair?code=…&api=… opened from outside the app.
  useEffect(() => {
    if (params.code && params.api) void open({ code: params.code, api: params.api });
  }, [params.code, params.api, open]);

  // The code lasts 120 s on the web; count down what's left.
  useEffect(() => {
    if (step !== "confirm") return;
    const t = setInterval(() => setLeft((n) => (n <= 1 ? 0 : n - 1)), 1000);
    return () => clearInterval(t);
  }, [step]);
  useEffect(() => {
    if (step === "confirm" && left === 0 && preview) setStep("expired");
  }, [left, step, preview]);

  async function confirm() {
    if (!link) return;
    if (!/^\d{6}$/.test(totp)) return setError("Enter the 6-digit code from your authenticator app.");
    setBusy(true);
    setError(null);
    try {
      if (!(await confirmWithDevice("Pair this phone with Dev Tower"))) {
        setError(`${method?.label ?? "The device"} didn't confirm it's you. Try again.`);
        return;
      }
      const r = await call<{ token: string }>(link.api, "/api/mobile/pair/claim", {
        body: { code: link.code, device: deviceName(), publicKey: await devicePublicKey(), totp },
      });
      const push = await registerPush(link.api, r.token);
      setPaired({ token: r.token, api: link.api, push });
      setStep("done");
    } catch (e) {
      // A wrong 2FA code keeps the sheet open; the code's own problems go back a step.
      if (e instanceof ApiError && e.code?.startsWith("PAIR_")) fail(e, canScan ? "scan" : "enter");
      else setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={TITLE[step]} onBack={step === "scan" || step === "enter" ? () => router.back() : undefined}>
      {error ? <Notice tone="danger">{error}</Notice> : null}

      {step === "scan" ? <Scan busy={busy} onLink={(l) => !scanned.current && ((scanned.current = true), void open(l))} onEnter={() => setStep("enter")} /> : null}

      {step === "enter" ? (
        <View className="gap-4">
          <Text>On the web, open Settings › Security, choose Pair a phone and type the code under the QR.{canScan ? "" : " Scanning works in the app on your phone."}</Text>
          <Field label="Server" value={api} onChangeText={setApi} placeholder="https://devtower.example.com" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          <Field label="Pairing code" value={code} onChangeText={setCode} placeholder="ABCD-EFGH" autoCapitalize="characters" autoCorrect={false} />
          <Button busy={busy} disabled={!api.trim() || !code.trim()} onPress={() => void open({ api: api.trim(), code: code.trim() })}>
            <Text>Continue</Text>
          </Button>
          {canScan ? (
            <Button variant="ghost" onPress={() => setStep("scan")}>
              <Text>Scan instead</Text>
            </Button>
          ) : null}
        </View>
      ) : null}

      {step === "confirm" && preview ? (
        <View className="gap-4">
          <View className="gap-1">
            <Text variant="name">{preview.email}</Text>
            <Text>
              {method?.biometric
                ? `This phone gets Pulse, alerts and remote backups, and ${method.label} unlocks the vault. Values stay masked.`
                : "This phone gets Pulse, alerts and remote backups. The vault unlocks with your device passcode and a 2FA code. Values stay masked."}
            </Text>
          </View>
          <CodeField value={totp} onChange={setTotp} />
          <Button busy={busy} onPress={() => void confirm()}>
            <Text>{method?.biometric ? `Confirm with ${method.label}` : method ? "Confirm with passcode" : "Pair this phone"}</Text>
          </Button>
          <Button variant="ghost" onPress={() => setStep(canScan ? "scan" : "enter")}>
            <Text>Cancel</Text>
          </Button>
          <Text variant="muted">The pairing code expires in {left} seconds.</Text>
        </View>
      ) : null}

      {step === "expired" ? (
        <View className="gap-4">
          <Text>On the web, press New code. Codes last 120 seconds so a photo of one can&apos;t be reused.</Text>
          <Button onPress={() => (setCode(""), setStep(canScan ? "scan" : "enter"))}>
            <Text>{canScan ? "Scan the new code" : "Type the new code"}</Text>
          </Button>
        </View>
      ) : null}

      {step === "blocked" ? (
        <View className="gap-4">
          <Text>This account needs a Passkey and 2FA before a phone can join it. Set them up on the web, then pair again.</Text>
          <Button onPress={() => void Linking.openURL(link?.api ?? api)}>
            <Text>Open on the web</Text>
          </Button>
        </View>
      ) : null}

      {step === "done" && paired ? (
        <View className="gap-4">
          <Text>
            It&apos;s listed as {deviceName()} in Settings › Security on the web.{method?.biometric ? ` ${method.label} unlocks the vault here.` : ""}
          </Text>
          <Text>{paired.push ? `Push is off. ${paired.push}` : "Push alerts are on."}</Text>
          <Button onPress={() => void signIn({ api: paired.api, token: paired.token })}>
            <Text>Open Pulse</Text>
          </Button>
        </View>
      ) : null}
    </Screen>
  );
}

function Scan({ busy, onLink, onEnter }: { busy: boolean; onLink: (l: Link) => void; onEnter: () => void }) {
  const [perm, ask] = useCameraPermissions();
  const [bad, setBad] = useState(false);
  return (
    <View className="gap-3">
      <Text>On the web, open Settings › Security, choose Pair a phone and point the camera at the code.</Text>
      {perm?.granted ? (
        <View className="aspect-square overflow-hidden rounded-lg">
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={
              busy
                ? undefined
                : ({ data }) => {
                    const l = parsePairLink(data);
                    setBad(!l);
                    if (l) onLink(l);
                  }
            }
          />
        </View>
      ) : (
        <Button onPress={() => void ask()}>
          <Text>Allow camera</Text>
        </Button>
      )}
      {perm?.granted ? (
        <Text variant="muted" aria-live="polite">
          {bad ? "That isn't a Dev Tower pairing code." : busy ? "Checking the code…" : "Looking for a code. Each one lasts 120 seconds."}
        </Text>
      ) : null}
      <Button variant="outline" onPress={onEnter}>
        <Text>Type the code instead</Text>
      </Button>
    </View>
  );
}
