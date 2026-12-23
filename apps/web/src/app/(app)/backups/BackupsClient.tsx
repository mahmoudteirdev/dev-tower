"use client";

import { Copy } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { plural } from "@/components/project-issues";
import { StepUpDialog, stepUpRequest, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Badge, Button, Dialog, IconButton, Pager, usePages, type BadgeTone } from "@/components/ui";
import { LIST_CAP } from "@/lib/format";

export type Integrity = "running" | "failed" | "drilling" | "verified" | "drill-failed" | "partial" | "not-drilled";

/** "Verified" only ever means a restore drill passed. */
const INTEGRITY: Record<Integrity, { label: string; tone: BadgeTone; row?: string }> = {
  running: { label: "Running", tone: "neutral" },
  failed: { label: "Failed", tone: "danger", row: "is-danger-soft" },
  drilling: { label: "Drilling", tone: "neutral" },
  verified: { label: "Verified", tone: "ok" },
  "drill-failed": { label: "Drill failed", tone: "danger", row: "is-danger-soft" },
  partial: { label: "Partial", tone: "warn", row: "is-warn" },
  "not-drilled": { label: "Not drilled", tone: "neutral" },
};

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
  integrity: Integrity;
  attention: boolean;
  failed: boolean;
  running: boolean;
  drillable: boolean;
  source: string | null;
}

/**
 * Re-renders the server page while a backup or drill is running, 2 s after the
 * last refresh came back. A refresh cancels the one before it, so on a fixed
 * timer a server slower than that would never update the page.
 */
export function RefreshWhileRunning({ running }: { running: boolean }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  useEffect(() => {
    if (!running || refreshing) return;
    const timer = setTimeout(() => startRefresh(() => router.refresh()), 2000);
    return () => clearTimeout(timer);
  }, [running, refreshing, router]);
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

/** `note`: what to say while a backup or drill takes long; empty otherwise. */
export function SnapshotsTable({ rows, columns, note }: { rows: SnapshotRow[]; columns: { target: string; label: string }[]; note: string }) {
  const [filter, setFilter] = useState("All");
  const [drillRun, setDrillRun] = useState<SnapshotRow | null>(null);
  const shown = rows.filter(FILTERS.find((f) => f.label === filter)!.test);
  const paged = usePages(shown, filter);

  return (
    <section className="ui-col" style={{ gap: 12 }}>
      <div className="ui-row ui-wrap" style={{ gap: "8px 16px" }}>
        <h2 className="t-heading">Snapshots</h2>
        {rows.length > 0 && <div className="ui-row ui-wrap" role="group" aria-label="Filter snapshots">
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
        </div>}
        <span className="t-sm c-muted" role="status">{note}</span>
      </div>
      {shown.length === 0 ? (
        <div className="ui-col" style={{ gap: 2 }}>
          <span className="t-sub">{rows.length === 0 ? "Nothing here yet" : filter === "Failed" ? "No failed backups" : "Nothing needs attention"}</span>
          <span className="t-sm c-muted">
            {rows.length === 0
              ? "Run a backup to make the first encrypted copy of each linked Postgres database."
              : filter === "Failed" ? "No run or restore drill in this list failed." : "Every backup in this list has passed a restore drill."}
          </span>
        </div>
      ) : (
        <div className="ui-scroll">
          <table className="ui-table is-strips" role="table" aria-label="Snapshots">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader">Project</th>
                <th role="columnheader">Taken</th>
                <th role="columnheader">Size</th>
                <th role="columnheader">Copies</th>
                <th role="columnheader">SHA-256</th>
                <th role="columnheader">Integrity</th>
                <th role="columnheader">
                  <span className="ui-sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {paged.rows.map((r) => (
                <tr key={r.runId} role="row" className={INTEGRITY[r.integrity].row}>
                  <td role="cell">
                    <Link href={`/backups/runs/${r.runId}`} className="strip-name ui-cell-link" title={`${r.project}, ${r.database}, run #${r.number}`}>
                      {r.project}
                    </Link>
                  </td>
                  <td role="cell" className="c-muted">
                    {/* May break between the day and the time, nowhere else. */}
                    <span style={{ whiteSpace: "nowrap" }}>{r.at.split(" ")[0]}</span>{" "}
                    <span style={{ whiteSpace: "nowrap" }}>{r.at.split(" ").slice(1).join(" ")}</span>
                  </td>
                  <td role="cell" data-label="Size" style={{ whiteSpace: "nowrap" }}>{r.size}</td>
                  <td role="cell" data-label="Copies">
                    <Copies row={r} columns={columns} />
                  </td>
                  <td role="cell" data-label="SHA-256">
                    {r.sha ? (
                      <span className="ui-row" style={{ gap: 4, display: "inline-flex" }}>
                        <code className="t-codesm" style={{ whiteSpace: "nowrap" }}>{r.sha}</code>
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
                  <td role="cell">
                    <Badge tone={INTEGRITY[r.integrity].tone}>{INTEGRITY[r.integrity].label}</Badge>
                  </td>
                  <td role="cell" style={{ textAlign: "right" }}>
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
      <Pager {...paged.pager} label="Snapshots" cap={LIST_CAP} />
      <DrillFlow run={drillRun} onClose={() => setDrillRun(null)} />
    </section>
  );
}

/** The destinations a run reached, then the ones that refused it. */
function Copies({ row, columns }: { row: SnapshotRow; columns: { target: string; label: string }[] }) {
  const sent = columns.filter((c) => row.targets[c.target]);
  const reached = sent.filter((c) => row.targets[c.target]!.ok);
  const refused = sent.filter((c) => !row.targets[c.target]!.ok);
  if (!sent.length) return <span className="c-muted">{row.running ? "Still running" : "None"}</span>;
  return (
    <>
      {reached.map((c) => c.label).join(", ")}
      {refused.map((c) => (
        <div key={c.target} className="c-danger" title={row.targets[c.target]!.error ?? undefined}>{c.label} failed</div>
      ))}
    </>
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
  return (
    <>
      {/* Step-up opens on top of this dialog; closing this one would end the flow. */}
      <Dialog
        open
        onClose={close}
        tone="plain"
        title={prod ? `Restore ${run.project}` : `Restore drill of ${run.project}`}
        primary={
          phase !== "running"
            ? prod
              ? { label: "Verify and restore production", variant: "danger", disabled: typed.trim() !== run.project }
              : { label: "Verify and start drill", variant: "lock" }
            : { label: "Done", loading: !done, loadingLabel: prod ? "Restoring…" : "Drilling…" }
        }
        onConfirm={phase !== "running" ? () => setPhase("verify") : close}
        cancelLabel={phase !== "running" ? "Cancel" : "Close"}
      >
        {phase !== "running" ? (
          <>
            <dl className="ui-dl">
              <dt>Backup</dt>
              <dd>Run #{run.number}, {run.at}, {run.size}</dd>
              <dt>Database</dt>
              <dd>{run.database}</dd>
              {run.source && <><dt>Read from</dt><dd>{run.source}</dd></>}
              <dt>SHA-256</dt>
              <dd><code className="t-codesm">{run.sha}</code></dd>
            </dl>
            <div className="ui-col" role="radiogroup" aria-label="Restore into" style={{ gap: 4 }}>
              {([
                ["scratch", "Scratch database (drill)", "A temporary copy: row counts are compared with the backup, then it's deleted. Production is untouched."],
                ["production", "Production database", "Replaces live data. Use only for a real incident."],
              ] as const).map(([id, label, help]) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={target === id}
                  className={target === id ? "ui-option is-on" : "ui-option"}
                  onClick={() => setTarget(id)}
                >
                  <span className="t-sub">{label}</span>
                  <span className="t-sm c-muted">{help}</span>
                </button>
              ))}
            </div>
            {prod && (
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
            )}
          </>
        ) : (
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
                      ? `${result.tables} tables, ${result.rows?.toLocaleString("en-US")} rows; row counts match backup #${run.number}. The data from before is in the newest backup.`
                      : `${result.tables} tables, ${result.rows?.toLocaleString("en-US")} rows; row counts match. The scratch database was deleted.`
                  }
                />
              ) : (
                <Alert
                  tone="danger"
                  title={prod ? "Restore didn't finish" : "Drill failed"}
                  body={
                    result?.mismatches?.length
                      ? `${plural(result.mismatches.length, "table differs", "tables differ")}, e.g. ${result.mismatches[0]!.table}: expected ${result.mismatches[0]!.expected}, restored ${result.mismatches[0]!.restored ?? "none"}.`
                      : result?.error
                  }
                />
              )}
            </div>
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
