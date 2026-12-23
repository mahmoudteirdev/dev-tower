import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Screen, Skeleton } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { Pipeline, RunBackupSheet } from "../../src/backup";
import { useLoad, type BackupData } from "../../src/load";
import { useSession } from "../../src/session";

/** An upload is only "uploaded"; "verified" would need a restore drill. */
function headline({ project, run }: BackupData) {
  if (!run) return `No backup of ${project.name} yet`;
  if (run.status === "RUNNING") return `Backing up ${project.name}`;
  return `The last backup of ${project.name} ${run.status === "OK" ? "was uploaded" : run.status === "PARTIAL" ? "had problems" : "failed"}`;
}

/** A failed (or running) backup: what happened, each destination, the timeline, retry and acknowledge. */
export default function Incident() {
  const { project } = useLocalSearchParams<{ project: string }>();
  const { request } = useSession();
  const load = useCallback(() => request<BackupData>(`/api/mobile/backup?project=${encodeURIComponent(project ?? "")}`), [request, project]);
  const { data, error, refreshing, refresh, reload } = useLoad(load);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const run = data?.run ?? null;
  const running = run?.status === "RUNNING";

  // Follow a running backup until it finishes.
  useEffect(() => {
    if (!running) return;
    const t = setInterval(reload, 2000);
    return () => clearInterval(t);
  }, [running, reload]);

  async function acknowledge() {
    setBusy(true);
    setProblem(null);
    try {
      await request("/api/mobile/backup/ack", { body: { project } });
      reload();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const failed = run && (run.status === "FAILED" || run.status === "PARTIAL");
  return (
    <Screen
      title={data ? headline(data) : "Backup"}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      {!data && !error ? <Skeleton /> : null}

      {data && !run ? <Text>{data.source ? "Run the first one now." : "No database is linked to this project. Run dt scan in its folder."}</Text> : null}

      {data && run ? (
        <View className="gap-3">
          <Text>{run.what}</Text>
          <Pipeline run={run} destinations={data.destinations} />
          <Text variant="muted">
            Run {run.number}, started {run.when}
            {run.size ? `, ${run.size}` : ""}.
          </Text>
          {run.fingerprint ? <Text variant="code">sha256:{run.fingerprint}</Text> : null}
        </View>
      ) : null}

      {data && confirming ? (
        <RunBackupSheet
          backup={data}
          onCancel={() => setConfirming(false)}
          onStarted={() => {
            setConfirming(false);
            reload();
          }}
        />
      ) : null}

      {data && !confirming ? (
        <View className="gap-3">
          {data.canRun && !running ? (
            <Button variant={failed || !run ? "default" : "outline"} onPress={() => setConfirming(true)}>
              <Text>{failed ? "Retry backup" : "Run backup now"}</Text>
            </Button>
          ) : null}
          {failed && data.canRun ? (
            <Button variant="outline" busy={busy} disabled={run.acknowledged} onPress={() => void acknowledge()}>
              <Text>{run.acknowledged ? "Acknowledged" : "Acknowledge"}</Text>
            </Button>
          ) : null}
          {run ? (
            <Button
              variant="ghost"
              onPress={() => router.push({ pathname: "/ai", params: { ask: `Is ${data.project.name} safe? Its last backup (run #${run.number}) ${failed ? "failed" : "finished"}.` } })}
            >
              <Text>Ask Copilot</Text>
            </Button>
          ) : null}
        </View>
      ) : null}

      {run ? (
        <View className="gap-2">
          <Text variant="heading">Timeline (UTC)</Text>
          {run.timeline.map((t, i) => (
            <View key={i} className="flex-row gap-3">
              <Text variant="code">{t.at}</Text>
              <Text className="flex-1">{t.what}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
