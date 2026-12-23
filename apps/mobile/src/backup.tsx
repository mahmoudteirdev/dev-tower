import { useEffect, useState } from "react";
import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Text } from "@/components/ui/text";
import { unlockMethod } from "./device";
import type { BackupData } from "./load";
import { useSession } from "./session";
import { signFor } from "./step-up";

type Run = NonNullable<BackupData["run"]>;

/** dump → encrypt → each destination, read from the run's log as it goes. */
export function Pipeline({ run, destinations }: { run: Run; destinations: string[] }) {
  const lines = run.timeline.map((t) => t.what);
  const steps: { label: string; state: "done" | "failed" | "waiting" }[] = [
    { label: "Dump", state: lines.some((l) => l.startsWith("dump ok")) ? "done" : "waiting" },
    { label: "Encrypt", state: lines.some((l) => l.startsWith("encrypt ok")) ? "done" : "waiting" },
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
  const word = { done: "Done", failed: "Failed", waiting: run.status === "RUNNING" ? "Waiting" : "Not reached" };
  const color = { done: "text-ok", failed: "text-danger", waiting: "text-ink-muted" };
  return (
    <View className="gap-1">
      {steps.map((s) => (
        <View key={s.label} className="flex-row justify-between gap-3">
          <Text className="flex-1">{s.label}</Text>
          <Text className={color[s.state]}>{word[s.state]}</Text>
        </View>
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
    <View className="gap-3">
      <Text variant="heading">Back up {backup.project.name} now?</Text>
      <Text>
        The server dumps the {backup.source ? `${backup.source} ` : ""}database, encrypts it and uploads it to {to}.
      </Text>
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      <Button busy={busy} onPress={() => void confirm()}>
        <Text>Confirm with {method}</Text>
      </Button>
      <Button variant="ghost" disabled={busy} onPress={onCancel}>
        <Text>Cancel</Text>
      </Button>
    </View>
  );
}
