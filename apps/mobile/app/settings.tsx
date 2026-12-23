import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Switch, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Screen, Skeleton } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { usePalette } from "@/lib/palette";
import { ApiError } from "../src/api";
import { unlockMethod } from "../src/device";
import { useLoad, type Prefs, type Settings as SettingsData } from "../src/load";
import { registerPush } from "../src/push";
import { useSession } from "../src/session";

function ago(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d < 1 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
}

export default function Settings() {
  const { request, session, signOut } = useSession();
  const load = useCallback(() => request<SettingsData>("/api/mobile/settings"), [request]);
  const { data, error, refresh } = useLoad(load);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pushNote, setPushNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  const [unlock, setUnlock] = useState("Face ID and a 2FA code");
  const disarm = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (data) setPrefs(data.prefs);
  }, [data]);
  useEffect(() => {
    void unlockMethod().then((m) => setUnlock(m?.biometric ? `${m.label} and a 2FA code` : "your passcode and a 2FA code"));
    return () => clearTimeout(disarm.current);
  }, []);

  async function save(next: Partial<Prefs>) {
    if (!prefs) return;
    const before = prefs;
    setPrefs({ ...prefs, ...next });
    setNote(null);
    try {
      setPrefs((await request<{ prefs: Prefs }>("/api/mobile/settings", { method: "PUT", body: next })).prefs);
    } catch (e) {
      setPrefs(before);
      setNote(e instanceof Error ? e.message : "Couldn't save that.");
    }
  }

  async function turnOnPush() {
    if (!session) return;
    setBusy(true);
    const why = await registerPush(session.api, session.token);
    setPushNote(why);
    setBusy(false);
    if (!why) refresh();
  }

  async function unpair() {
    if (!armed) {
      setArmed(true);
      disarm.current = setTimeout(() => setArmed(false), 4000);
      return;
    }
    setBusy(true);
    try {
      await request("/api/mobile/unpair", { body: {} });
      await signOut();
    } catch (e) {
      // 401: already revoked on the web, and request() has signed out.
      if (!(e instanceof ApiError && e.status === 401)) setNote(e instanceof Error ? e.message : "Couldn't unpair.");
      setArmed(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={data ? "This phone is paired" : "Settings"} onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))}>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {note ? <Notice>{note}</Notice> : null}
      {!data && !error ? <Skeleton /> : null}

      {data && prefs ? (
        <>
          <Text>
            {data.device.label} was paired {ago(data.device.pairedAt)} with {data.user.email}.
          </Text>

          <View className="gap-3">
            <Text variant="heading">Push alerts</Text>
            {data.device.pushRegistered ? null : (
              <>
                <Text>{pushNote ?? "Push is off on this phone."}</Text>
                <Button busy={busy} onPress={() => void turnOnPush()}>
                  <Text>Turn on push</Text>
                </Button>
              </>
            )}
            <Setting title="Leaks and shared hosts" detail="Always on" value />
            <Setting title="Failed backups" value={prefs.backups} onChange={(v) => void save({ backups: v })} />
            <Setting
              title="Project names on the lock screen"
              detail={prefs.projectNames ? "Key names and values never show there" : "Alerts say only that something needs you"}
              value={prefs.projectNames}
              onChange={(v) => void save({ projectNames: v })}
            />
          </View>

          <View className="gap-3">
            <Text variant="heading">Vault</Text>
            <Text>Opens with {unlock}. Locks after 5 minutes, or when you leave the app.</Text>
          </View>

          <Button variant={armed ? "danger" : "outline"} busy={busy} onPress={() => void unpair()}>
            <Text>{armed ? "Tap again to unpair and sign out" : "Unpair this phone"}</Text>
          </Button>
        </>
      ) : null}
    </Screen>
  );
}

/** A switch with its name. Without `onChange` it's fixed. */
function Setting({ title, detail, value, onChange }: { title: string; detail?: string; value: boolean; onChange?: (v: boolean) => void }) {
  const palette = usePalette();
  return (
    <View className="min-h-11 flex-row items-center gap-3">
      <View className="flex-1">
        <Text>{title}</Text>
        {detail ? <Text variant="muted">{detail}</Text> : null}
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        disabled={!onChange}
        onValueChange={onChange}
        trackColor={{ true: palette.accent, false: palette["line-control"] }}
        thumbColor={value ? palette["on-accent"] : palette.surface}
      />
    </View>
  );
}
