import * as Clipboard from "expo-clipboard";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, RefreshControl, TextInput, View } from "react-native";
import { ApiError } from "../../src/api";
import { unlockMethod } from "../../src/device";
import { useLoad, type VaultData } from "../../src/load";
import { useSession } from "../../src/session";
import { signFor, type StepUp } from "../../src/step-up";
import { c } from "../../src/theme";
import { Badge, Banner, Button, Card, Chip, Screen, Skeleton, T, s } from "../../src/ui";

const ENVS = [
  ["production", "Production"],
  ["preview", "Preview"],
  ["local", "Local"],
] as const;
type Env = (typeof ENVS)[number][0];

const mmss = (ms: number) => {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
};

export default function Vault() {
  const { request } = useSession();
  const load = useCallback(() => request<VaultData>("/api/mobile/vault"), [request]);
  const { data, error, refreshing, refresh } = useLoad(load);

  const [slug, setSlug] = useState<string | null>(null);
  const [env, setEnv] = useState<Env>("production");
  // The one project this phone has open, and until when (the server checks it too).
  const [open, setOpen] = useState<{ project: string; until: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [method, setMethod] = useState("Face ID");
  const [proof, setProof] = useState<StepUp | null>(null);
  const [totp, setTotp] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [copied, setCopied] = useState<{ key: string; clearAt: number } | null>(null);
  const clearAt = useRef(0);

  useEffect(() => {
    void unlockMethod().then((m) => m && setMethod(m.label));
  }, []);

  useEffect(() => {
    if (!data) return;
    setOpen(data.unlocked ? { project: data.unlocked.project, until: Date.parse(data.unlocked.until) } : null);
    setSlug((cur) => (cur && data.projects.some((p) => p.slug === cur) ? cur : (data.unlocked?.project ?? data.projects[0]?.slug ?? null)));
  }, [data]);

  const clearClipboard = useCallback(() => {
    if (!clearAt.current) return;
    clearAt.current = 0;
    setCopied(null);
    void Clipboard.setStringAsync("");
  }, []);

  // One clock for the unlock countdown and the clipboard.
  useEffect(() => {
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (clearAt.current && n >= clearAt.current) clearClipboard();
    }, 1000);
    return () => clearInterval(t);
  }, [clearClipboard]);

  const unlocked = open && open.until > now ? open : null;

  // Leaving the app locks the vault. A pending clipboard clear runs on return if its time passed.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") {
        setOpen((cur) => {
          if (cur) void request("/api/mobile/vault/lock", { body: {} }).catch(() => undefined);
          return null;
        });
        setProof(null);
        setTotp("");
      }
      if (state === "active" && clearAt.current && Date.now() >= clearAt.current) clearClipboard();
    });
    return () => sub.remove();
  }, [request, clearClipboard]);

  const project = data?.projects.find((p) => p.slug === slug) ?? null;
  const isOpen = !!unlocked && unlocked.project === slug;
  const keys = project ? project.envs[env] : [];

  async function confirmDevice() {
    setProblem(null);
    setBusy(true);
    try {
      const signed = await signFor(request, "vault.unlock", "Unlock the vault");
      if (!signed) setProblem(`${method} didn't confirm it's you. Try again.`);
      setProof(signed);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function unlock() {
    if (!proof || !slug) return;
    if (!/^\d{6}$/.test(totp)) return setProblem("Enter the 6-digit code from your authenticator app.");
    setProblem(null);
    setBusy(true);
    try {
      const r = await request<{ project: string; until: string }>("/api/mobile/vault/unlock", { body: { project: slug, stepUp: { ...proof, totp } } });
      setOpen({ project: r.project, until: Date.parse(r.until) });
      setProof(null);
      setTotp("");
    } catch (e) {
      // A stale or refused signature needs Face ID again; a wrong code keeps it.
      if (e instanceof ApiError && e.code !== "STEP_UP_FAILED") setProof(null);
      setProblem(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(key: string) {
    if (!slug) return;
    setProblem(null);
    try {
      const r = await request<{ value: string; clearAfterSeconds: number }>("/api/mobile/vault/copy", { body: { project: slug, env, key } });
      await Clipboard.setStringAsync(r.value);
      const at = Date.now();
      clearAt.current = at + r.clearAfterSeconds * 1000;
      setNow(at);
      setCopied({ key, clearAt: clearAt.current });
    } catch (e) {
      if (e instanceof ApiError && e.code === "VAULT_LOCKED") setOpen(null);
      setProblem(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  return (
    <Screen refresh={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.beacon} />}>
      <View style={s.between}>
        <T.Title>Vault</T.Title>
        {isOpen ? <Badge label={`UNLOCKED · ${mmss(unlocked.until - now)}`} tone="ok" /> : <Badge label="LOCKED" tone="vault" />}
      </View>

      {error ? <Banner tone="danger">{error}</Banner> : null}
      {problem ? <Banner tone="danger">{problem}</Banner> : null}
      {copied ? (
        <Banner tone="ok">
          {copied.key} copied · Clipboard clears in {Math.max(0, Math.ceil((copied.clearAt - now) / 1000))} s
        </Banner>
      ) : null}
      {!data && !error ? <Skeleton /> : null}

      {data && !data.projects.length ? (
        <Card>
          <T.Heading>No projects yet</T.Heading>
          <T.Muted>Add one on the web or with dt scan.</T.Muted>
        </Card>
      ) : null}

      {data && project ? (
        <>
          {data.projects.length > 1 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {data.projects.map((p) => (
                <Chip key={p.slug} label={p.name} selected={p.slug === slug} onPress={() => (setSlug(p.slug), setProof(null), setTotp(""))} />
              ))}
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            {ENVS.map(([e, label]) => (
              <Chip key={e} label={label} selected={env === e} onPress={() => setEnv(e)} />
            ))}
          </View>
          <T.Muted>{project.name} · values stay masked; copy puts them on the clipboard only.</T.Muted>

          <Card>
            {keys.length ? (
              keys.map((key) => (
                <View key={key} style={[s.between, { minHeight: 44 }]}>
                  <View style={{ flex: 1 }}>
                    <T.Body numberOfLines={1} style={{ fontFamily: "monospace" }}>
                      {key}
                    </T.Body>
                    <T.Muted>••••••••••••</T.Muted>
                  </View>
                  <View style={{ width: 96 }}>
                    <Button
                      label={copied?.key === key ? `${Math.max(0, Math.ceil((copied.clearAt - now) / 1000))} s` : "Copy"}
                      variant="secondary"
                      disabled={!isOpen}
                      onPress={() => void copy(key)}
                    />
                  </View>
                </View>
              ))
            ) : (
              <T.Muted>No keys in {ENVS.find(([e]) => e === env)![1].toLowerCase()}.</T.Muted>
            )}
          </Card>

          {!isOpen ? (
            <Card tone="vault">
              <T.Heading>Unlock vault</T.Heading>
              <T.Muted>{method}, then your TOTP code</T.Muted>
              {unlocked ? <T.Muted>Opening this project locks {unlocked.project}.</T.Muted> : null}
              {!proof ? (
                <Button label={`Use ${method}`} busy={busy} onPress={() => void confirmDevice()} />
              ) : (
                <>
                  <Badge label={`${method.toUpperCase()} VERIFIED`} tone="ok" />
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
                  <Button label="Unlock for 5 minutes" busy={busy} disabled={totp.length !== 6} onPress={() => void unlock()} />
                </>
              )}
              <T.Muted>Re-locks when the app goes to the background.</T.Muted>
            </Card>
          ) : (
            <Button
              label="Lock now"
              variant="secondary"
              onPress={() => {
                setOpen(null);
                void request("/api/mobile/vault/lock", { body: {} }).catch(() => undefined);
              }}
            />
          )}
        </>
      ) : null}
    </Screen>
  );
}
