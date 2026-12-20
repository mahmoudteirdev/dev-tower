import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl, View } from "react-native";
import { Pipeline, RunBackupSheet } from "../../src/backup";
import { useLoad, type BackupData } from "../../src/load";
import { useSession } from "../../src/session";
import { c } from "../../src/theme";
import { Badge, Banner, Button, Card, Screen, Skeleton, T, s } from "../../src/ui";

const TITLE = { RUNNING: "Backup running", OK: "Backup verified", PARTIAL: "Backup failed", FAILED: "Backup failed" } as const;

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
    <Screen refresh={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.beacon} />}>
      <Button label="‹ Back" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      <View style={s.between}>
        <T.Title style={{ flex: 1 }}>{run ? TITLE[run.status] : "Backups"}</T.Title>
        {run ? <Badge label={running ? "RUNNING" : failed ? "OPEN" : "RESOLVED"} tone={running ? "vault" : failed ? "danger" : "ok"} /> : null}
      </View>

      {error ? <Banner tone="danger">{error}</Banner> : null}
      {problem ? <Banner tone="danger">{problem}</Banner> : null}
      {!data && !error ? <Skeleton /> : null}

      {data ? (
        <T.Muted>
          {data.project.name}
          {run ? ` · run #${run.number} · ${run.started}` : ""}
        </T.Muted>
      ) : null}

      {data && !run ? (
        <Card>
          <T.Heading>No backup yet</T.Heading>
          <T.Muted>{data.source ? "Run the first one now." : "No database is linked to this project. Run dt scan in its folder."}</T.Muted>
        </Card>
      ) : null}

      {data && run ? (
        <>
          <Card tone={failed ? "danger" : undefined}>
            <T.Label>What happened</T.Label>
            <T.Body>{run.what}</T.Body>
            <Pipeline run={run} destinations={data.destinations} />
            {run.fingerprint ? (
              <T.Muted style={{ fontFamily: "monospace" }}>
                sha256:{run.fingerprint}
                {run.size ? ` · ${run.size}` : ""}
              </T.Muted>
            ) : null}
          </Card>

          <Card>
            <T.Label>Timeline</T.Label>
            {run.timeline.map((t, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 12, minHeight: 28 }}>
                <T.Muted style={{ fontFamily: "monospace", width: 44 }}>{t.at}</T.Muted>
                <T.Body style={{ flex: 1 }}>{t.what}</T.Body>
              </View>
            ))}
            <T.Muted>Times in UTC.</T.Muted>
          </Card>
        </>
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

      {data && data.canRun && !running && !confirming ? (
        <Button label={run ? "Retry backup" : "Run backup now"} variant={failed || !run ? "primary" : "secondary"} onPress={() => setConfirming(true)} />
      ) : null}
      {failed && data?.canRun ? (
        <Button label={run.acknowledged ? "Acknowledged" : "Acknowledge"} variant="secondary" busy={busy} disabled={run.acknowledged} onPress={() => void acknowledge()} />
      ) : null}
      {data && run ? (
        <Button
          label="Ask Copilot"
          variant="ghost"
          onPress={() => router.push({ pathname: "/ai", params: { ask: `Is ${data.project.name} safe? Its last backup (run #${run.number}) ${failed ? "failed" : "finished"}.` } })}
        />
      ) : null}
    </Screen>
  );
}
