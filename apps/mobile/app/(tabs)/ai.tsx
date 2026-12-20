import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { TextInput, View } from "react-native";
import { Pipeline, RunBackupSheet } from "../../src/backup";
import type { AssistantReply, BackupData, Projects } from "../../src/load";
import { useSession } from "../../src/session";
import { c } from "../../src/theme";
import { Badge, Banner, Button, Card, Chip, Screen, T, s } from "../../src/ui";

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
      const r = await request<AssistantReply>("/api/mobile/assistant", { body: { messages: next.map(({ role, text }) => ({ role, text })) } });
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
    <Screen>
      <View style={s.between}>
        <T.Title>AI</T.Title>
        <Badge label="SECRETS REDACTED" tone="ok" />
      </View>
      {problem ? <Banner tone="danger">{problem}</Banner> : null}

      {!messages.length ? <T.Muted>Ask about your projects, backups and drift. Values are never sent to the model.</T.Muted> : null}
      {messages.map((m, i) =>
        m.role === "user" ? (
          <View key={i} style={{ alignSelf: "flex-end", maxWidth: "85%", backgroundColor: c["beacon-soft"], borderRadius: 12, padding: 12 }}>
            <T.Body>{m.text}</T.Body>
          </View>
        ) : (
          <Card key={i}>
            <T.Label>Copilot · {m.provider}</T.Label>
            <T.Body>{m.text}</T.Body>
            <T.Muted>
              {m.redacted ? `${m.redacted} value${m.redacted === 1 ? "" : "s"} redacted · ` : ""}0 secrets sent
            </T.Muted>
          </Card>
        ),
      )}
      {busy ? <T.Muted>Copilot is thinking…</T.Muted> : null}

      {picking ? (
        <Card>
          <T.Heading>Back up which project?</T.Heading>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {picking.map((p) => (
              <Chip key={p.slug} label={p.name} selected={false} onPress={() => (setPicking(null), void loadBackup(p.slug).catch((e: Error) => setProblem(e.message)))} />
            ))}
          </View>
          <Button label="Cancel" variant="ghost" onPress={() => setPicking(null)} />
        </Card>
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
          <Banner>
            {backup.source ? "Viewers can't start backups." : `No database is linked to ${backup.project.name}. Run dt scan in its folder.`}
          </Banner>
        )
      ) : null}

      {backup && run ? (
        <Card>
          <View style={s.between}>
            <T.Heading style={{ flex: 1 }}>
              Backup · {backup.project.name} · #{run.number}
            </T.Heading>
            <Badge
              label={run.status === "RUNNING" ? "RUNNING" : run.status === "OK" ? "VERIFIED" : "FAILED"}
              tone={run.status === "RUNNING" ? "vault" : run.status === "OK" ? "ok" : "danger"}
            />
          </View>
          <Pipeline run={run} destinations={backup.destinations} />
          {run.status !== "RUNNING" ? <T.Muted>{run.what}</T.Muted> : null}
          {run.fingerprint ? (
            <T.Muted style={{ fontFamily: "monospace" }}>
              sha256:{run.fingerprint}
              {run.size ? ` · ${run.size}` : ""}
            </T.Muted>
          ) : null}
        </Card>
      ) : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip label="Run backup now" selected={false} onPress={() => void runBackup()} />
        <Chip label="Explain drift" selected={false} onPress={() => void send(DRIFT)} />
      </View>
      <TextInput
        style={[s.input, { minHeight: 88, textAlignVertical: "top", paddingTop: 12 }]}
        value={input}
        onChangeText={setInput}
        placeholder="Ask Copilot…"
        placeholderTextColor={c["ink-subtle"]}
        multiline
        maxLength={4000}
        accessibilityLabel="Message to Copilot"
      />
      <Button label="Send" busy={busy} disabled={!input.trim()} onPress={() => void send(input)} />
    </Screen>
  );
}
