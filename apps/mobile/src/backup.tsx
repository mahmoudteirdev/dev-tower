import { useEffect, useState } from "react";
import { View } from "react-native";
import { unlockMethod } from "./device";
import type { BackupData } from "./load";
import { useSession } from "./session";
import { signFor } from "./step-up";
import { type Tone } from "./theme";
import { Badge, Banner, Button, Card, T } from "./ui";

type Run = NonNullable<BackupData["run"]>;

/** dump → encrypt → each destination, read from the run's log as it goes. */
export function Pipeline({ run, destinations }: { run: Run; destinations: string[] }) {
  const lines = run.timeline.map((t) => t.what);
  const steps: { label: string; state: "done" | "failed" | "waiting" }[] = [
    { label: "dump", state: lines.some((l) => l.startsWith("dump ok")) ? "done" : "waiting" },
    { label: "encrypt", state: lines.some((l) => l.startsWith("encrypt ok")) ? "done" : "waiting" },
    ...(run.uploads.length ? run.uploads.map((u) => u.label) : destinations).map((label) => {
      const u = run.uploads.find((x) => x.label === label);
      return { label, state: u ? (u.ok ? "done" : "failed") : ("waiting" as const) } as const;
    }),
  ];
  // A run that stopped before uploading failed at its first unfinished step.
  if (run.status === "FAILED" && !run.uploads.length) {
    const first = steps.find((s) => s.state === "waiting");
    if (first) first.state = "failed";
  }
  const tone: Record<string, Tone> = { done: "ok", failed: "danger", waiting: "muted" };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {steps.map((s) => (
        <Badge key={s.label} label={`${s.label}${s.state === "done" ? " ✓" : s.state === "failed" ? " ✕" : ""}`} tone={tone[s.state]} />
      ))}
    </View>
  );
}

/** "Run backup for shop-api?" confirmed with Face ID (no 2FA: a backup reveals nothing). */
export function RunBackupSheet({ backup, onStarted, onCancel }: { backup: BackupData; onStarted: () => void; onCancel: () => void }) {
  const { request } = useSession();
  const [method, setMethod] = useState("Face ID");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    void unlockMethod().then((m) => m && setMethod(m.label));
  }, []);

  async function confirm() {
    setBusy(true);
    setProblem(null);
    try {
      const signed = await signFor(request, "backup.run", `Back up ${backup.project.name}`);
      if (!signed) return setProblem(`${method} didn't confirm it's you. Try again.`);
      await request("/api/mobile/backup/run", { body: { project: backup.project.slug, stepUp: signed } });
      onStarted();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const to = backup.destinations.length ? backup.destinations.join(" and ") : "no destination yet";
  return (
    <Card tone="vault">
      <T.Heading>Run backup for {backup.project.name}?</T.Heading>
      <T.Muted>
        Dumps {backup.source ?? "the database"}, encrypts on the server worker with AES-256-GCM, uploads to {to}.
      </T.Muted>
      {problem ? <Banner tone="danger">{problem}</Banner> : null}
      <Button label={`Confirm with ${method}`} busy={busy} onPress={() => void confirm()} />
      <Button label="Cancel" variant="ghost" disabled={busy} onPress={onCancel} />
    </Card>
  );
}
