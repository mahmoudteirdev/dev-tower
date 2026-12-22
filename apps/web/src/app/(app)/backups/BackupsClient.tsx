"use client";

import { Copy } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { StepUpDialog, stepUpRequest, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Badge, Button, Dialog, IconButton, type BadgeTone } from "@/components/ui";

export interface SnapshotRow {
  runId: string;
  number: number;
  project: string;
  database: string;
  at: string;
  size: string;
  sha: string | null;
  shaFull: string | null;
  /** Upload result per destination column; null = not sent there. */
  targets: Record<string, { ok: boolean; error: string | null } | null>;
  integrity: { label: string; tone: BadgeTone };
  attention: boolean;
  failed: boolean;
  running: boolean;
  drillable: boolean;
  source: string | null;
}

/** Re-renders the server page every 2 s while a backup or drill is running. */
export function RefreshWhileRunning({ running }: { running: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(timer);
  }, [running, router]);
  return null;
}

/** "Run backup now" / "Retry now": starts runs, then shows them (or one run's page). */
export function RunBackupButton({ jobId, label, primary = true }: { jobId?: string; label: string; primary?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/backups/run", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(jobId ? { jobId } : {}),
    });
    const data = (await res.json().catch(() => ({}))) as { runIds?: string[]; error?: string };
    setBusy(false);
    if (!res.ok) return setError(data.error ?? "Couldn't start the backup.");
    if (jobId && data.runIds?.[0]) router.push(`/backups/runs/${data.runIds[0]}`);
    else router.refresh();
  }

  return (
    <span className="ui-col" style={{ gap: 4, alignItems: "flex-end" }}>
      <Button variant={primary ? "primary" : "default"} loading={busy} loadingLabel="Starting…" onClick={run}>
        {label}
      </Button>
      {error && (
        <span className="t-sm c-danger" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}

const FILTERS = [
  { label: "All", test: () => true },
  { label: "Needs attention", test: (r: SnapshotRow) => r.attention },
  { label: "Failed", test: (r: SnapshotRow) => r.failed },
];

export function SnapshotsTable({ rows, columns }: { rows: SnapshotRow[]; columns: { target: string; label: string }[] }) {
  const [filter, setFilter] = useState("All");
  const [drillRun, setDrillRun] = useState<SnapshotRow | null>(null);
  const shown = rows.filter(FILTERS.find((f) => f.label === filter)!.test);

  return (
    <section className="dt-panel">
      <div className="dt-panel-head" style={{ flexWrap: "wrap" }}>
        <h2 className="dt-panel-title">Snapshots</h2>
        <div className="ui-row ui-wrap" role="group" aria-label="Filter snapshots">
          {FILTERS.map((f) => (
            <button
              key={f.label}
              type="button"
              className={filter === f.label ? "ui-chip is-on" : "ui-chip"}
              aria-pressed={filter === f.label}
              onClick={() => setFilter(f.label)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <div className="ui-col" style={{ alignItems: "center", padding: 40, textAlign: "center" }}>
          <span className="t-sub">{rows.length === 0 ? "No backups yet" : filter === "Failed" ? "No failed backups" : "Nothing needs attention"}</span>
          <span className="t-sm c-muted">
            {rows.length === 0
              ? "Run a backup to make the first encrypted copy of each linked Postgres database."
              : "Every backup in this list has passed a restore drill."}
          </span>
        </div>
      ) : (
        <div className="ui-scroll">
          <table className="ui-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Taken</th>
                <th>Size</th>
                {columns.map((c) => (
                  <th key={c.target}>{c.label}</th>
                ))}
                <th>SHA-256</th>
                <th>Integrity</th>
                <th>
                  <span className="ui-sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.runId}>
                  <td>
                    <Link href={`/backups/runs/${r.runId}`} className="t-code ui-cell-link" title={`${r.project} · ${r.database} · run #${r.number}`}>
                      {r.project}
                    </Link>
                  </td>
                  <td className="t-codesm c-muted" style={{ whiteSpace: "nowrap" }}>{r.at}</td>
                  <td className="t-codesm">{r.size}</td>
                  {columns.map((c) => {
                    const t = r.targets[c.target];
                    return (
                      <td key={c.target}>
                        {t ? (
                          <span title={t.error ?? undefined}>
                            <Badge tone={t.ok ? "ok" : "danger"}>{t.ok ? "UPLOADED" : "FAILED"}</Badge>
                          </span>
                        ) : (
                          <span className="c-muted" title={r.running ? "Still running" : "Not sent here"}>—</span>
                        )}
                      </td>
                    );
                  })}
                  <td>
                    {r.sha ? (
                      <span className="ui-row" style={{ gap: 4 }}>
                        <code className="t-codesm">sha256:{r.sha}</code>
                        <IconButton
                          label={`Copy SHA-256 of run #${r.number}`}
                          icon={<Copy className="dt-icon" aria-hidden />}
                          onClick={() => navigator.clipboard.writeText(r.shaFull!)}
                        />
                      </span>
                    ) : (
                      <span className="c-muted">—</span>
                    )}
                  </td>
                  <td>
                    <Badge tone={r.integrity.tone}>{r.integrity.label}</Badge>
                  </td>
                  <td style={{ textAlign: "right" }}>
                    {r.drillable && (
                      <Button size="sm" onClick={() => setDrillRun(r)} aria-label={`Restore drill of ${r.project} run #${r.number}`}>
                        Drill
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <DrillFlow run={drillRun} onClose={() => setDrillRun(null)} />
    </section>
  );
}

/** "Start restore drill" in the page header: drills the newest backup that can be drilled. */
export function StartDrillButton({ run }: { run: SnapshotRow | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button disabled={!run} title={run ? undefined : "Run a backup first"} onClick={() => setOpen(true)}>
        Start restore drill
      </Button>
      <DrillFlow run={open ? run : null} onClose={() => setOpen(false)} />
    </>
  );
}

interface DrillResult {
  status: "RUNNING" | "PASSED" | "FAILED";
  tables: number | null;
  rows: number | null;
  mismatches: { table: string; expected: number; restored: number | null }[] | null;
  error: string | null;
  source: string | null;
  target: "scratch" | "production";
}

const PIPE = ["download", "SHA-256", "decrypt", "restore", "compare"];
const PROD_PIPE = ["safety backup", "download", "restore", "compare"];

/**
 * Restore: pick scratch (a drill) or production → confirm → step-up → running
 * (polls) → result. Production also needs the project's name typed, backs up
 * the current data first and restores in one transaction.
 */
function DrillFlow({ run, onClose }: { run: SnapshotRow | null; onClose: () => void }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"confirm" | "verify" | "running">("confirm");
  const [drillId, setDrillId] = useState<string | null>(null);
  const [result, setResult] = useState<DrillResult | null>(null);
  const [slow, setSlow] = useState(false);
  const [target, setTarget] = useState<"scratch" | "production">("scratch");
  const [typed, setTyped] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);
  const prod = target === "production";

  useEffect(() => {
    if (!drillId) return;
    let stop = false;
    const slowTimer = setTimeout(() => setSlow(true), 10_000);
    const poll = async () => {
      const res = await fetch(`/api/backups/drill?id=${encodeURIComponent(drillId)}`);
      const data = (await res.json()) as DrillResult;
      if (stop) return;
      setResult(data);
      if (data.status === "RUNNING") setTimeout(poll, 2000);
    };
    void poll();
    return () => {
      stop = true;
      clearTimeout(slowTimer);
    };
  }, [drillId]);

  // The button that started the drill is disabled while it runs; move focus to the result.
  const finished = !!result && result.status !== "RUNNING";
  useEffect(() => {
    if (finished) resultRef.current?.focus();
  }, [finished]);

  if (!run) return null;

  function close() {
    const finished = result && result.status !== "RUNNING";
    setPhase("confirm");
    setDrillId(null);
    setResult(null);
    setSlow(false);
    setTarget("scratch");
    setTyped("");
    onClose();
    if (finished || drillId) router.refresh();
  }

  async function verify(proof: StepUpProof) {
    const res = prod
      ? await stepUpRequest<{ drillId: string }>("/api/backups/restore", { runId: run!.runId, confirm: typed }, proof)
      : await stepUpRequest<{ drillId: string }>("/api/backups/drill", { runId: run!.runId }, proof);
    if ("error" in res) return res;
    setDrillId(res.data.drillId);
    setPhase("running");
  }

  const done = result && result.status !== "RUNNING";
  const passed = result?.status === "PASSED";
  // Mark steps done only once the result is known; a count mismatch fails "compare".
  const pipeClass = (step: string) =>
    !done ? "dt-pipe"
    : passed ? "dt-pipe is-done"
    : result.mismatches?.length ? (step === "compare" ? "dt-pipe is-failed" : "dt-pipe is-done")
    : "dt-pipe";

  return (
    <>
      {/* Step-up opens on top of this dialog; closing this one would end the flow. */}
      <Dialog
        open
        onClose={close}
        tone="plain"
        title={<>{prod ? "Restore" : "Restore drill"} · <code className="t-code">{run.project}</code></>}
        primary={
          phase !== "running"
            ? prod
              ? { label: "Verify and restore production", variant: "danger", disabled: typed.trim() !== run.project }
              : { label: "Verify and start drill", variant: "vault" }
            : { label: "Done", loading: !done, loadingLabel: prod ? "Restoring…" : "Drilling…" }
        }
        onConfirm={phase !== "running" ? () => setPhase("verify") : close}
        cancelLabel={phase !== "running" ? "Cancel" : "Close"}
      >
        {phase !== "running" ? (
          <>
            <div className="ui-card ui-col" style={{ gap: 4 }}>
              <code className="t-code">
                Run #{run.number} · {run.at} · {run.size}
              </code>
              <span className="t-codesm c-muted">
                sha256:{run.sha} · {run.database}
                {run.source ? ` · from ${run.source}` : ""}
              </span>
            </div>
            <div className="ui-col" role="radiogroup" aria-label="Restore into" style={{ gap: 8 }}>
              {([
                ["scratch", "Scratch database (drill)", "A temporary copy, deleted afterwards. Production is untouched."],
                ["production", "Production database", "Replaces live data. Use only for a real incident."],
              ] as const).map(([id, label, help]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={target === id}
                  className="ui-card ui-col"
                  style={{ gap: 2, textAlign: "left", font: "inherit", color: "inherit", cursor: "pointer", borderColor: target === id ? (id === "production" ? "var(--danger)" : "var(--beacon)") : "var(--line)" }}
                  onClick={() => setTarget(id)}
                >
                  <span className="t-sub">{label}</span>
                  <span className="t-sm c-muted">{help}</span>
                </button>
              ))}
            </div>
            {prod ? (
              <>
                <Alert
                  tone="danger"
                  title="This replaces the current data"
                  body={`Restore ${run.project} from the ${run.at} backup? Dev Tower backs up the current data first, then restores in one transaction: if anything fails, nothing changes.`}
                />
                <div className="dt-field">
                  <label htmlFor="restore-confirm">Type <code className="dt-code">{run.project}</code> to confirm</label>
                  <input id="restore-confirm" className="dt-input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
                </div>
              </>
            ) : (
              <Alert
                tone="warn"
                title="Drill into a scratch database"
                body={`Restores ${run.project} from this backup into a temporary database, compares row counts with the backup, then deletes it. Production is untouched.`}
              />
            )}
          </>
        ) : (
          <>
            <div className="dt-pipeline" aria-hidden>
              {(prod ? PROD_PIPE : PIPE).map((step, i, all) => (
                <span key={step} className="ui-row" style={{ gap: "var(--space-1)" }}>
                  <span className={pipeClass(step)}>
                    {step}
                  </span>
                  {i < all.length - 1 && <span className="dt-pipe-sep">→</span>}
                </span>
              ))}
            </div>
            <div aria-live="polite" ref={resultRef} tabIndex={-1} style={{ outline: "none" }}>
              {!done ? (
                <p className="t-sm c-muted" style={{ margin: 0 }}>
                  {prod ? "Backing up the current data, then restoring production…" : "Restoring into a scratch database…"}
                  {slow && " Still working. You can leave this page; the result will show in Snapshots."}
                </p>
              ) : passed ? (
                <Alert
                  tone="ok"
                  title={prod ? "Production restored" : "Drill passed"}
                  body={
                    prod
                      ? `${result.tables} tables · ${result.rows?.toLocaleString("en-US")} rows · row counts match backup #${run.number}. The data from before is in the newest backup.`
                      : `${result.tables} tables · ${result.rows?.toLocaleString("en-US")} rows · row counts match. The scratch database was deleted.`
                  }
                />
              ) : (
                <Alert
                  tone="danger"
                  title={prod ? "Restore didn't finish" : "Drill failed"}
                  body={
                    result?.mismatches?.length
                      ? `${result.mismatches.length} tables differ, e.g. ${result.mismatches[0]!.table}: expected ${result.mismatches[0]!.expected}, restored ${result.mismatches[0]!.restored ?? "none"}.`
                      : result?.error
                  }
                />
              )}
            </div>
          </>
        )}
      </Dialog>
      <StepUpDialog
        open={phase === "verify"}
        // Also fires after a successful verify; only a cancel goes back to confirm.
        onClose={() => setPhase((p) => (p === "verify" ? "confirm" : p))}
        reason={prod ? `Restoring ${run.project} over production` : `Restoring ${run.project} into a scratch database`}
        onVerify={verify}
      />
    </>
  );
}
