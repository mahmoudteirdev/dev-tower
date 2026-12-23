import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { CodeField, Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Screen, Skeleton } from "@/components/ui/screen";
import { Strip, StripList } from "@/components/ui/strip";
import { Text } from "@/components/ui/text";
import { ApiError } from "../../src/api";
import { unlockMethod } from "../../src/device";
import { useLoad, type LeakData, type LeakKeyState } from "../../src/load";
import { useSession } from "../../src/session";
import { signFor } from "../../src/step-up";

type Key = NonNullable<LeakData["incident"]>["keys"][number];

const STATE: Record<LeakKeyState, string> = { TODO: "To rotate", ROTATED: "Rotated", UPDATED: "Replaced", DEAD: "Old key dead", SKIPPED: "Not in history" };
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

  const name = data?.project.name ?? project;
  const next = keys.find((k) => !handled(k))?.key;

  return (
    <Screen
      title={!data ? "Leak response" : !incident ? `No open leak in ${name}` : left ? `${left} ${left === 1 ? "key" : "keys"} in ${name} may be public` : `Every key in ${name} is handled`}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {problem && !sheet ? <Notice tone="danger">{problem}</Notice> : null}
      {!data && !error ? <Skeleton /> : null}
      {data && !incident ? <Text>.env is in .gitignore and nothing is waiting here.</Text> : null}

      {incident ? (
        <>
          <Text>Opened {incident.opened}. Any key that reached Git counts as public.</Text>

          <StripList label="Leaked keys">
            {keys.map((k) => {
              const provider = k.console?.name ?? "the provider";
              const checking = busy === k.key && k.state !== "TODO";
              // One main action on the screen: the open form, else the first key still waiting.
              const main = !sheet && k.key === next ? "default" : "outline";
              return (
                <Strip key={k.key} tone={k.state === "UPDATED" && k.check?.includes("still accepts") ? "danger-soft" : undefined}>
                  <View>
                    <Text variant="code">{k.key}</Text>
                    <Text variant="muted">{checking ? "Checking…" : STATE[k.state]}</Text>
                  </View>

                  {k.state === "TODO" ? (
                    <>
                      <Text>Make a new key at {provider} and revoke the old one.</Text>
                      <Button variant={main} busy={busy === k.key} onPress={() => void openProvider(k)}>
                        <Text>{k.console ? `Open ${k.console.name}` : "I've rotated it"}</Text>
                      </Button>
                    </>
                  ) : null}

                  {k.state === "ROTATED" && !k.sameEverywhere ? <Text>This key had different values per environment. Replace it on the web, one value each.</Text> : null}

                  {k.state === "ROTATED" && k.sameEverywhere && sheet !== k.key ? (
                    <Button variant={main} onPress={() => (setSheet(k.key), setValue(""), setTotp(""), setProblem(null))}>
                      <Text>Paste the new value</Text>
                    </Button>
                  ) : null}

                  {sheet === k.key && k.state === "ROTATED" ? (
                    <View className="gap-3">
                      <Text>It replaces the old value in {k.envs.join(", ")}.</Text>
                      <Field label={`New value for ${k.key}`} value={value} onChangeText={setValue} secureTextEntry autoCapitalize="none" autoCorrect={false} />
                      <CodeField value={totp} onChange={setTotp} />
                      {problem ? <Notice tone="danger">{problem}</Notice> : null}
                      <Button busy={busy === k.key} onPress={() => void update(k.key)}>
                        <Text>{busy === k.key ? "Checking the old key…" : `Confirm with ${method}`}</Text>
                      </Button>
                      <Button variant="ghost" onPress={() => (setSheet(null), setProblem(null))}>
                        <Text>Cancel</Text>
                      </Button>
                    </View>
                  ) : null}

                  {k.state === "UPDATED" ? (
                    <>
                      <Text>The new value is in place.{k.check ? ` Old key: ${k.check}.` : ""}</Text>
                      <Button variant={main} busy={busy === k.key} onPress={() => void step(k.key, { action: "check" })}>
                        <Text>Check the old key again</Text>
                      </Button>
                      <Button variant="ghost" disabled={busy === k.key} onPress={() => void step(k.key, { action: "confirm" })}>
                        <Text>I revoked it at {provider}</Text>
                      </Button>
                    </>
                  ) : null}

                  {k.state === "DEAD" && k.check ? <Text>Old key: {k.check}.</Text> : null}
                </Strip>
              );
            })}
          </StripList>

          <View className="gap-3">
            <Text>Cleaning Git history needs your laptop, so you close the response on the web.</Text>
            {done && !left ? <Notice tone="ok">Keys handled. Closing the response and cleaning Git history wait for you on the web.</Notice> : null}
            <Button variant={left ? "outline" : "default"} disabled={!!left} onPress={() => setDone(true)}>
              <Text>Mark keys as handled</Text>
            </Button>
            {webLeak ? (
              <Button variant="ghost" onPress={() => void Linking.openURL(webLeak)}>
                <Text>Open the response on the web</Text>
              </Button>
            ) : null}
          </View>
        </>
      ) : null}
    </Screen>
  );
}
