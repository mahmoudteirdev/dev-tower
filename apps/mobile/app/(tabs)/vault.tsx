import * as Clipboard from "expo-clipboard";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Choices } from "@/components/ui/choice";
import { CodeField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Screen, Skeleton } from "@/components/ui/screen";
import { Strip, StripList } from "@/components/ui/strip";
import { Text } from "@/components/ui/text";
import { ApiError } from "../../src/api";
import { unlockMethod } from "../../src/device";
import { useLoad, type VaultData } from "../../src/load";
import { useSession } from "../../src/session";
import { signFor, type StepUp } from "../../src/step-up";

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

  const clears = copied ? Math.max(0, Math.ceil((copied.clearAt - now) / 1000)) : 0;

  return (
    <Screen
      title={!project ? "Vault" : isOpen ? `${project.name} is open for ${mmss(unlocked.until - now)}` : "The vault is locked"}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {copied ? (
        <Notice tone="ok">
          {copied.key} copied. The clipboard clears in {clears} s.
        </Notice>
      ) : null}
      {!data && !error ? <Skeleton /> : null}
      {data && !data.projects.length ? <Text>No projects yet. Run dt scan in a project folder on your laptop to add one.</Text> : null}

      {data && project ? (
        <>
          {data.projects.length > 1 ? (
            <Choices label="Project" options={data.projects.map((p) => [p.slug, p.name] as const)} value={project.slug} onPick={(v) => (setSlug(v), setProof(null), setTotp(""))} />
          ) : null}

          {!isOpen ? (
            <View className="gap-3">
              <Text>
                Open {project.name} with {method} and a 2FA code. It locks again after 5 minutes, or when you leave the app.
                {unlocked ? ` This locks ${unlocked.project}.` : ""}
              </Text>
              {!proof ? (
                <Button busy={busy} onPress={() => void confirmDevice()}>
                  <Text>Use {method}</Text>
                </Button>
              ) : (
                <>
                  <CodeField value={totp} onChange={setTotp} />
                  <Button busy={busy} disabled={totp.length !== 6} onPress={() => void unlock()}>
                    <Text>Unlock for 5 minutes</Text>
                  </Button>
                </>
              )}
            </View>
          ) : null}

          <View className="gap-3">
            <Choices label="Environment" options={ENVS} value={env} onPick={setEnv} />
            {keys.length ? (
              <StripList label="Keys">
                {keys.map((key) => (
                  <Strip key={key}>
                    <View className="flex-row items-center gap-3">
                      <Text variant="code" className="flex-1">
                        {key}
                      </Text>
                      <Button variant="outline" className="min-w-20 px-3" disabled={!isOpen} accessibilityLabel={`Copy ${key}`} onPress={() => void copy(key)}>
                        <Text>{copied?.key === key ? "Copied" : "Copy"}</Text>
                      </Button>
                    </View>
                  </Strip>
                ))}
              </StripList>
            ) : (
              <Text>No keys in {ENVS.find(([e]) => e === env)![1].toLowerCase()}.</Text>
            )}
            <Text variant="muted">Values never show here. Copy puts one on the clipboard for {data.clipboardSeconds} seconds.</Text>
          </View>

          {isOpen ? (
            <Button
              variant="outline"
              onPress={() => {
                setOpen(null);
                void request("/api/mobile/vault/lock", { body: {} }).catch(() => undefined);
              }}
            >
              <Text>Lock now</Text>
            </Button>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
