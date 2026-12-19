import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { ApiError } from "../src/api";
import { unlockMethod } from "../src/device";
import { useLoad, type Prefs, type Settings as SettingsData } from "../src/load";
import { registerPush } from "../src/push";
import { useSession } from "../src/session";
import { Badge, Banner, Button, Card, Row, Screen, Skeleton, T, s } from "../src/ui";

function ago(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d < 1 ? "today" : `${d} d ago`;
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
  const [unlock, setUnlock] = useState("Face ID + 2FA");
  const disarm = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (data) setPrefs(data.prefs);
  }, [data]);
  useEffect(() => {
    void unlockMethod().then((m) => setUnlock(m?.biometric ? `${m.label} + 2FA` : "Passcode + 2FA"));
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
    <Screen>
      <View style={s.between}>
        <T.Title>Settings</T.Title>
        <Button label="Done" variant="ghost" onPress={() => router.back()} />
      </View>
      {error ? <Banner tone="danger">{error}</Banner> : null}
      {note ? <Banner>{note}</Banner> : null}
      {!data && !error ? <Skeleton /> : null}

      {data && prefs ? (
        <>
          <Card>
            <View style={s.between}>
              <View style={{ flex: 1 }}>
                <T.Heading>{data.user.name}</T.Heading>
                <T.Muted>{data.user.email}</T.Muted>
              </View>
              <Badge label="AAL2" tone="ok" />
            </View>
          </Card>

          <T.Label>Notifications</T.Label>
          <Card>
            <Row title="Leaks and shared hosts" detail="Always immediate" value locked />
            <Row title="Failed backups" detail="Immediate" value={prefs.backups} onChange={(v) => void save({ backups: v })} />
            {data.device.pushRegistered ? (
              <T.Muted>Push is on for this phone.</T.Muted>
            ) : (
              <>
                <Button label="Turn on push" variant="secondary" busy={busy} onPress={() => void turnOnPush()} />
                {pushNote ? <T.Muted>{pushNote}</T.Muted> : null}
              </>
            )}
          </Card>

          <T.Label>On the lock screen</T.Label>
          <Card>
            <T.Muted>Never key names or values.</T.Muted>
            <Row title="Project name" detail={prefs.projectNames ? "“Leak · acme-api”" : "“Dev Tower · Something needs your attention.”"} value={prefs.projectNames} onChange={(v) => void save({ projectNames: v })} />
          </Card>

          <T.Label>Security</T.Label>
          <Card>
            <Row title="Vault unlock" detail={unlock} />
            <Row title="Auto-lock vault" detail="After 5 min" />
          </Card>

          <T.Label>This device</T.Label>
          <Card>
            <Row title={data.device.label} detail={`Paired ${ago(data.device.pairedAt)}`} />
            <Button label={armed ? "Tap again to unpair · signs out now" : "Unpair this phone"} variant="danger" busy={busy} onPress={() => void unpair()} />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
