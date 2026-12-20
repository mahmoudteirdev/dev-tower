import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, TextInput, View } from "react-native";
import { ApiError } from "../../src/api";
import { unlockMethod } from "../../src/device";
import { useLoad, type LeakData, type LeakKeyState } from "../../src/load";
import { useSession } from "../../src/session";
import { signFor } from "../../src/step-up";
import { c, type Tone } from "../../src/theme";
import { Badge, Banner, Button, Card, Screen, Skeleton, T, s } from "../../src/ui";

type Key = NonNullable<LeakData["incident"]>["keys"][number];

const BADGE: Record<LeakKeyState, [string, Tone]> = {
  TODO: ["TODO", "danger"],
  ROTATED: ["ROTATED", "warn"],
  UPDATED: ["REPLACED", "warn"],
  DEAD: ["DEAD ✓", "ok"],
  SKIPPED: ["NOT IN HISTORY", "muted"],
};
const handled = (k: Key) => k.state === "DEAD" || k.state === "SKIPPED";

/** Rotate, replace and check each leaked key. Closing the response and cleaning Git history stay on the web. */
export default function Leak() {
  const { project } = useLocalSearchParams<{ project: string }>();
  const { request, session } = useSession();
  const load = useCallback(() => request<LeakData>(`/api/mobile/leak?project=${encodeURIComponent(project ?? "")}`), [request, project]);
  const { data, error, refreshing, refresh } = useLoad(load);

  const [method, setMethod] = useState("Face ID");
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The "Paste new value" sheet, for one key at a time.
  const [sheet, setSheet] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [totp, setTotp] = useState("");
  const [done, setDone] = useState(false);

  useEffect(() => {
    void unlockMethod().then((m) => m && setMethod(m.label));
  }, []);

  const incident = data?.incident ?? null;
  const keys = incident?.keys ?? [];
  const left = keys.filter((k) => !handled(k)).length;
  const webLeak = session ? `${session.api}/projects/${data?.project.slug ?? project}/leak-response` : null;

  async function step(key: string, body: Record<string, unknown>) {
    setProblem(null);
    setBusy(key);
    try {
      await request("/api/mobile/leak", { body: { project, key, ...body } });
      refresh();
      return true;
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Something went wrong.");
      if (e instanceof ApiError && e.code === "LEAK_REFUSED") refresh();
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function openProvider(k: Key) {
    if (k.console) void Linking.openURL(k.console.url);
    await step(k.key, { action: "rotated" });
  }

  async function update(key: string) {
    if (!value.trim()) return setProblem("Paste the new value from the provider.");
    if (!/^\d{6}$/.test(totp)) return setProblem("Enter the 6-digit code from your authenticator app.");
    setProblem(null);
    setBusy(key);
    try {
      const signed = await signFor(request, "leak.update", `Replace ${key}`);
      if (!signed) return setProblem(`${method} didn't confirm it's you. Try again.`);
      if (await step(key, { action: "update", value, stepUp: { ...signed, totp } })) {
        setSheet(null);
        setValue("");
        setTotp("");
      }
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen refresh={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.beacon} />}>
      <Button label="‹ Back" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      <View style={s.between}>
        <T.Title style={{ flex: 1 }}>Leak · {data?.project.name ?? project}</T.Title>
        {incident ? <Badge label={left ? "URGENT" : "RESOLVED"} tone={left ? "danger" : "ok"} /> : null}
      </View>

      {error ? <Banner tone="danger">{error}</Banner> : null}
      {problem ? <Banner tone="danger">{problem}</Banner> : null}
      {!data && !error ? <Skeleton /> : null}

      {data && !incident ? (
        <Card>
          <T.Heading>No open leak response</T.Heading>
          <T.Muted>.env is in .gitignore and nothing is waiting here.</T.Muted>
        </Card>
      ) : null}

      {incident ? (
        <>
          <T.Muted>Opened {incident.opened}</T.Muted>
          <T.Label>
            Rotate each key · {keys.length - left} of {keys.length}
          </T.Label>

          {keys.map((k) => {
            const [label, tone] = BADGE[k.state];
            const provider = k.console?.name ?? "the provider";
            return (
              <Card key={k.key} tone={k.state === "TODO" ? "danger" : undefined}>
                <View style={s.between}>
                  <T.Heading style={{ flex: 1, fontFamily: "monospace" }}>{k.key}</T.Heading>
                  <Badge label={busy === k.key && k.state !== "TODO" ? "CHECKING" : label} tone={busy === k.key && k.state !== "TODO" ? "vault" : tone} />
                </View>

                {k.state === "TODO" ? (
                  <>
                    <T.Muted>Make a new key at {provider} and revoke the old one.</T.Muted>
                    <Button label={k.console ? `Open ${k.console.name} ↗` : "I've rotated it"} busy={busy === k.key} onPress={() => void openProvider(k)} />
                  </>
                ) : null}

                {k.state === "ROTATED" && !k.sameEverywhere ? (
                  <T.Muted>This key had different values per environment. Replace it on the web, one value each.</T.Muted>
                ) : null}

                {k.state === "ROTATED" && k.sameEverywhere && sheet !== k.key ? (
                  <>
                    <T.Muted>Rotated at {provider}. Paste the new value so Dev Tower can replace the old one.</T.Muted>
                    <Button label="Paste new value" onPress={() => (setSheet(k.key), setValue(""), setTotp(""), setProblem(null))} />
                  </>
                ) : null}

                {sheet === k.key && k.state === "ROTATED" ? (
                  <View style={{ gap: 8 }}>
                    <T.Heading>Update {k.key}</T.Heading>
                    <T.Muted>
                      New value from {provider} · Written to {k.envs.join(", ")}. {method} confirms it's you.
                    </T.Muted>
                    <TextInput
                      style={s.input}
                      value={value}
                      onChangeText={setValue}
                      placeholder="New value"
                      placeholderTextColor={c["ink-subtle"]}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      accessibilityLabel={`New value for ${k.key}`}
                    />
                    <TextInput
                      style={s.input}
                      value={totp}
                      onChangeText={(v) => setTotp(v.replace(/\D/g, "").slice(0, 6))}
                      placeholder="6-digit code"
                      placeholderTextColor={c["ink-subtle"]}
                      keyboardType="number-pad"
                      textContentType="oneTimeCode"
                      autoComplete="one-time-code"
                      accessibilityLabel="Authenticator code"
                    />
                    <Button label={busy === k.key ? "Checking old key…" : `Confirm with ${method}`} busy={busy === k.key} onPress={() => void update(k.key)} />
                    <Button label="Cancel" variant="ghost" onPress={() => setSheet(null)} />
                  </View>
                ) : null}

                {k.state === "UPDATED" ? (
                  <>
                    <T.Muted>New value is live everywhere. {k.check ? `Old key: ${k.check}.` : ""}</T.Muted>
                    <Button label="Check again" variant="secondary" busy={busy === k.key} onPress={() => void step(k.key, { action: "check" })} />
                    <Button label={`I revoked it at ${provider}`} variant="ghost" disabled={busy === k.key} onPress={() => void step(k.key, { action: "confirm" })} />
                  </>
                ) : null}

                {k.state === "DEAD" ? <T.Muted>Old key: {k.check ?? "dead"}. New one live everywhere.</T.Muted> : null}
                {k.state === "SKIPPED" ? <T.Muted>Marked on the web as never in Git history.</T.Muted> : null}
              </Card>
            );
          })}

          <Card>
            <T.Muted>Cleaning Git history needs your laptop. It waits for you in the web leak response.</T.Muted>
            <Button label="Mark keys as handled" variant={left ? "secondary" : "primary"} disabled={!!left} onPress={() => setDone(true)} />
            <T.Muted>{left ? `${left} key${left === 1 ? "" : "s"} still live` : "Every old key is dead."}</T.Muted>
          </Card>
          {done && !left ? (
            <Banner tone="ok">Keys handled. Closing the response and cleaning Git history wait for you on the web.</Banner>
          ) : null}
          {webLeak ? <Button label="Open the web leak response ↗" variant="ghost" onPress={() => void Linking.openURL(webLeak)} /> : null}
        </>
      ) : null}
    </Screen>
  );
}
