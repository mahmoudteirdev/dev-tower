import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { Choices } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Pipeline, RunBackupSheet } from "../../src/backup";
import type { AssistantReply, BackupData, Projects } from "../../src/load";
import { useSession } from "../../src/session";

type Message = { role: "user" | "assistant"; text: string; provider?: string; redacted?: number };

const PROVIDER = { anthropic: "Claude", openai: "OpenAI", google: "Gemini" } as const;
const DRIFT = "Explain the drift in my projects: which keys differ between environments and what I should do about it.";

/** Copilot on the phone. Values are redacted on the server before the model sees anything. */
export default function Assistant() {
  const { ask } = useLocalSearchParams<{ ask?: string }>();
  const { request } = useSession();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // "Run backup now": pick a project, confirm, then follow the run.
  const [picking, setPicking] = useState<Projects["projects"] | null>(null);
  const [backup, setBackup] = useState<BackupData | null>(null);
  const [following, setFollowing] = useState(false);

  // "Ask Copilot" from an incident fills the question in.
  useEffect(() => {
    if (ask) setInput(ask);
  }, [ask]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const next = [...messages, { role: "user" as const, text: q }];
    setMessages(next);
    setInput("");
    setBusy(true);
    setProblem(null);
    try {
      const r = await request<AssistantReply>("/api/mobile/assistant", { body: { messages: next.map(({ role, text }) => ({ role, text })) }, timeoutMs: 130_000 });
      setMessages([...next, { role: "assistant", text: r.text, provider: PROVIDER[r.provider], redacted: r.redacted }]);
    } catch (e) {
      setMessages(messages);
      setInput(q);
      setProblem(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const loadBackup = useCallback(
    async (slug: string) => {
      const b = await request<BackupData>(`/api/mobile/backup?project=${encodeURIComponent(slug)}`);
      setBackup(b);
      return b;
    },
    [request],
  );

  async function runBackup() {
    setProblem(null);
    setFollowing(false);
    try {
      const { projects } = await request<Projects>("/api/mobile/projects");
      if (projects.length === 1) {
        setPicking(null);
        await loadBackup(projects[0]!.slug);
      } else {
        setBackup(null);
        setPicking(projects);
      }
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  // Follow the started run until it finishes.
  const slug = backup?.project.slug;
  const running = backup?.run?.status === "RUNNING";
  useEffect(() => {
    if (!following || !slug || !running) return;
    const t = setInterval(() => void loadBackup(slug).catch(() => undefined), 2000);
    return () => clearInterval(t);
  }, [following, slug, running, loadBackup]);

  const run = following ? (backup?.run ?? null) : null;
  return (
    <Screen title="Copilot">
      {problem ? <Notice tone="danger">{problem}</Notice> : null}

      {!messages.length ? <Text>Ask about your projects, backups and drift. Values are redacted before anything reaches the model.</Text> : null}
      {messages.map((m, i) =>
        m.role === "user" ? (
          <View key={i} className="max-w-[85%] self-end rounded-md bg-accent-soft px-4 py-3">
            <Text>{m.text}</Text>
          </View>
        ) : (
          <View key={i} className="gap-1">
            <Text selectable>{m.text}</Text>
            <Text variant="muted">
              {m.provider}, {m.redacted ? `${m.redacted} ${m.redacted === 1 ? "value" : "values"} redacted` : "nothing to redact"}
            </Text>
          </View>
        ),
      )}
      {busy ? (
        <Text variant="muted" aria-live="polite">
          Copilot is thinking…
        </Text>
      ) : null}

      {picking ? (
        <View className="gap-3">
          <Text variant="heading">{picking.length ? "Back up which project?" : "There are no projects to back up yet."}</Text>
          <Choices label="Project" options={picking.map((p) => [p.slug, p.name] as const)} onPick={(v) => (setPicking(null), void loadBackup(v).catch((e: Error) => setProblem(e.message)))} />
          <Button variant="ghost" onPress={() => setPicking(null)}>
            <Text>Cancel</Text>
          </Button>
        </View>
      ) : null}

      {backup && !following ? (
        backup.canRun ? (
          <RunBackupSheet
            backup={backup}
            onCancel={() => setBackup(null)}
            onStarted={() => {
              // Forget the previous run so its result doesn't show while the new one loads.
              setBackup({ ...backup, run: null });
              setFollowing(true);
              void loadBackup(backup.project.slug);
            }}
          />
        ) : (
          <Notice>{backup.source ? "Viewers can't start backups." : `No database is linked to ${backup.project.name}. Run dt scan in its folder.`}</Notice>
        )
      ) : null}

      {backup && run ? (
        <View className="gap-3">
          <Text variant="heading">
            {run.status === "RUNNING" ? `Backing up ${backup.project.name}` : `The backup of ${backup.project.name} ${run.status === "OK" ? "was uploaded" : run.status === "PARTIAL" ? "had problems" : "failed"}`}
          </Text>
          <Pipeline run={run} destinations={backup.destinations} />
          {run.status !== "RUNNING" ? <Text>{run.what}</Text> : null}
          {run.fingerprint ? <Text variant="code">sha256:{run.fingerprint}</Text> : null}
        </View>
      ) : null}

      <View className="gap-3">
        <Choices
          label="Suggestions"
          options={[["backup", "Run backup now"], ["drift", "Explain drift"]]}
          onPick={(v) => (v === "backup" ? void runBackup() : void send(DRIFT))}
        />
        <Field label="Message" value={input} onChangeText={setInput} multiline maxLength={4000} textAlignVertical="top" className="min-h-24 py-3" />
        <Button busy={busy} disabled={!input.trim()} onPress={() => void send(input)}>
          <Text>Send</Text>
        </Button>
      </View>
    </Screen>
  );
}
