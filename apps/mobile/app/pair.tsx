import { CameraView, useCameraPermissions } from "expo-camera";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, TextInput, View } from "react-native";
import { ApiError, call, parsePairLink } from "../src/api";
import { confirmWithDevice, deviceName, devicePublicKey, unlockMethod } from "../src/device";
import { registerPush } from "../src/push";
import { useSession } from "../src/session";
import { c, radius } from "../src/theme";
import { Banner, Button, Card, Screen, T, s } from "../src/ui";

type Link = { code: string; api: string };
type Preview = { email: string; name: string; expiresIn: number };
type Step = "scan" | "enter" | "confirm" | "done" | "blocked" | "expired";

const canScan = Platform.OS !== "web";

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
    <Screen>
      <T.Title>Pair this phone</T.Title>
      {error ? <Banner tone="danger">{error}</Banner> : null}

      {step === "scan" ? <Scan busy={busy} onLink={(l) => !scanned.current && ((scanned.current = true), void open(l))} onEnter={() => setStep("enter")} /> : null}

      {step === "enter" ? (
        <Card>
          <T.Muted>On the web, open Settings › Security › Pair a phone and type the code shown under the QR.</T.Muted>
          {!canScan ? <T.Muted>Scanning works in the app on your phone.</T.Muted> : null}
          <T.Label>Server</T.Label>
          <TextInput
            style={s.input}
            value={api}
            onChangeText={setApi}
            placeholder="https://devtower.example.com"
            placeholderTextColor={c["ink-subtle"]}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            accessibilityLabel="Server"
          />
          <T.Label>Pairing code</T.Label>
          <TextInput
            style={s.input}
            value={code}
            onChangeText={setCode}
            placeholder="ABCD-EFGH"
            placeholderTextColor={c["ink-subtle"]}
            autoCapitalize="characters"
            autoCorrect={false}
            accessibilityLabel="Pairing code"
          />
          <Button label="Continue" busy={busy} disabled={!api.trim() || !code.trim()} onPress={() => void open({ api: api.trim(), code: code.trim() })} />
          {canScan ? <Button label="Scan instead" variant="ghost" onPress={() => setStep("scan")} /> : null}
        </Card>
      ) : null}

      {step === "confirm" && preview ? (
        <Card>
          <T.Muted>Code found · expires in {left} s</T.Muted>
          <T.Heading>Pair with {preview.email}?</T.Heading>
          <T.Muted>
            {method?.biometric
              ? "This phone gets Pulse, alerts, Face ID vault unlock and remote backups. Values stay masked."
              : "This phone gets Pulse, alerts and remote backups. The vault will unlock with your device passcode plus a 2FA code. Values stay masked."}
          </T.Muted>
          <T.Label>2FA code</T.Label>
          <TextInput
            style={[s.input, { letterSpacing: 4 }]}
            value={totp}
            onChangeText={(v) => setTotp(v.replace(/\D/g, "").slice(0, 6))}
            placeholder="123456"
            placeholderTextColor={c["ink-subtle"]}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            accessibilityLabel="2FA code"
          />
          <Button
            label={method?.biometric ? `Confirm with ${method.label}` : method ? "Confirm with passcode + code" : "Confirm with code"}
            busy={busy}
            onPress={() => void confirm()}
          />
          <Button label="Cancel" variant="ghost" onPress={() => setStep(canScan ? "scan" : "enter")} />
        </Card>
      ) : null}

      {step === "expired" ? (
        <Card tone="warn">
          <T.Heading>That code expired</T.Heading>
          <T.Muted>On the web, press New code. Codes last 120 s so a photo of one can't be reused.</T.Muted>
          <Button label={canScan ? "Scan the new code" : "Enter the new code"} onPress={() => (setCode(""), setStep(canScan ? "scan" : "enter"))} />
        </Card>
      ) : null}

      {step === "blocked" ? (
        <Card tone="danger">
          <T.Heading>Pairing blocked</T.Heading>
          <T.Muted>This account hasn't finished Passkey + 2FA on the web, so it hasn't reached AAL2. Finish setup on the web, then pair again.</T.Muted>
          <Button label="Open on the web" variant="secondary" onPress={() => void Linking.openURL(link?.api ?? api)} />
        </Card>
      ) : null}

      {step === "done" && paired ? (
        <Card tone="ok">
          <T.Heading>{deviceName()} paired · AAL2</T.Heading>
          <T.Muted>Paired. This phone is listed in Settings › Security on the web.</T.Muted>
          {method?.biometric ? <T.Muted>{method.label} will unlock the vault on this device.</T.Muted> : null}
          {paired.push ? <T.Muted>Push is off: {paired.push}</T.Muted> : <T.Muted>Push alerts are on.</T.Muted>}
          <Button label="Open Pulse" onPress={() => void signIn({ api: paired.api, token: paired.token })} />
        </Card>
      ) : null}

      {step === "scan" || step === "enter" ? <Button label="Back" variant="ghost" onPress={() => router.back()} /> : null}
    </Screen>
  );
}

function Scan({ busy, onLink, onEnter }: { busy: boolean; onLink: (l: Link) => void; onEnter: () => void }) {
  const [perm, ask] = useCameraPermissions();
  const [bad, setBad] = useState(false);
  return (
    <View style={{ gap: 12 }}>
      <T.Muted>On the web, open Settings › Security › Pair a phone and point the camera at the code.</T.Muted>
      {perm?.granted ? (
        <View style={{ aspectRatio: 1, borderRadius: radius.lg, overflow: "hidden", borderWidth: 1, borderColor: c.line }}>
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
        <Card>
          <T.Muted>Dev Tower needs the camera to scan the pairing code.</T.Muted>
          <Button label="Allow camera" onPress={() => void ask()} />
        </Card>
      )}
      <T.Muted>{bad ? "That isn't a Dev Tower pairing code." : busy ? "Checking the code…" : "Looking for a pairing code… codes expire after 120 s."}</T.Muted>
      <Button label="Enter code instead" variant="secondary" onPress={onEnter} />
    </View>
  );
}
