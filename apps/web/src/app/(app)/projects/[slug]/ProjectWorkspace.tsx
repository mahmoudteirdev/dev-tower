"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { Alert, Badge, Button, Panel, TabPanel, Tabs } from "@/components/ui";
import { formatBytes } from "@/lib/format";
import type { WorkspaceProject } from "@/lib/workspace";
import { EnvMatrix } from "./EnvMatrix";

export interface HistoryRow {
  id: string;
  when: string;
  who: string;
  via: string;
  what: string;
  env: string | null;
  fingerprint: string | null;
  kind: "ENV" | "BACKUP" | "SECURITY" | string;
}

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "env", label: "Env matrix & diff" },
  { id: "backups", label: "Backups" },
  { id: "runbooks", label: "Runbooks" },
  { id: "history", label: "History" },
];
const HISTORY_FILTERS = [
  { label: "All", kind: null },
  { label: "Env", kind: "ENV" },
  { label: "Backups", kind: "BACKUP" },
  { label: "Security", kind: "SECURITY" },
];

// The URL hash keeps the tab on reload.
function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function downloadCsv(name: string, rows: HistoryRow[]) {
  const cells = [["When", "Who", "Via", "What", "Environment", "Fingerprint"]].concat(
    rows.map((h) => [h.when, h.who, h.via, h.what, h.env ?? "", h.fingerprint ?? ""]),
  );
  const csv = cells.map((r) => r.map((c) => `"${c.replaceAll('"', '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `${name}-history.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Client viewers never see key names: no env matrix and no history (it names keys). */
const VIEWER_TABS = TABS.filter((t) => t.id !== "env" && t.id !== "history");

/** Tabs of the project workspace; the env matrix is the default tab. */
export function ProjectWorkspace({ project: p, history, viewer = false }: { project: WorkspaceProject; history: HistoryRow[]; viewer?: boolean }) {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash.slice(1), () => "");
  const tabs = viewer ? VIEWER_TABS : TABS;
  const tab = tabs.some((t) => t.id === hash) ? hash : viewer ? "overview" : "env";
  const [historyKind, setHistoryKind] = useState<string | null>(null);
  const shownHistory = history.filter((h) => !historyKind || h.kind === historyKind);
  const unreachable = p.dataHosts.filter((d) => d.status !== "HEALTHY").length;

  return (
    <>
      <Tabs idPrefix="project" label="Project sections" items={tabs} active={tab} onChange={(id) => window.location.replace(`#${id}`)} />

      <TabPanel idPrefix="project" id="overview" active={tab}>
        <div className="ui-kpis">
          <div className="ui-kpi">
            <span className="t-label c-muted">Hosting</span>
            <span className="t-sub">{p.hosting}</span>
            <span className="t-sm c-muted">{p.productionUrl ?? "No production URL"}</span>
          </div>
          <div className="ui-kpi">
            <span className="t-label c-muted">Databases</span>
            <span className="t-sub">{p.databases.join(", ") || "None"}</span>
            {p.dataHosts.length > 0 && (
              <span className={unreachable ? "t-sm c-warn" : "t-sm c-muted"}>
                {unreachable ? `${unreachable} not healthy` : "All healthy at last check"}
              </span>
            )}
          </div>
          <div className="ui-kpi">
            <span className="t-label c-muted">Env keys</span>
            <span className="t-metric">{p.env.length}</span>
            <span className="t-sm c-muted">
              {p.driftKeys.length ? `${p.driftKeys.length} not the same everywhere` : "Same in every environment"}
            </span>
          </div>
        </div>
      </TabPanel>

      <TabPanel idPrefix="project" id="env" active={tab}>
        <div className="ui-col" style={{ gap: "var(--space-4)" }}>
          {p.leak ? (
            <Alert
              tone="danger"
              title="Leak · .gitignore"
              body={<><code className="dt-code">.env</code> is not in <code className="dt-code">.gitignore</code>. If it was pushed, treat the keys in it as public.</>}
              action={<Link className="dt-btn dt-btn-sm dt-btn-primary" href={`/projects/${p.slug}/leak-response`}>Start leak response</Link>}
            />
          ) : (
            <Alert tone="ok" title=".gitignore covers every .env file" body={`Checked at the last scan, ${p.scannedAt}`} />
          )}
          <EnvMatrix projectId={p.id} rows={p.env} scanned={p.scanned} />
        </div>
      </TabPanel>

      <TabPanel idPrefix="project" id="backups" active={tab}>
        <div className="ui-col" style={{ gap: "var(--space-4)" }}>
          <Panel>
            {p.backups.runs.length === 0 ? (
              <p className="t-sm c-muted" style={{ margin: 0, padding: "12px 16px" }}>
                Backups of this project&apos;s databases appear here after the first run.
              </p>
            ) : (
              p.backups.runs.map((run) => {
                const failed = run.targets.filter((t) => t.status === "FAILED").length;
                const state = !failed ? "VERIFIED" : failed === run.targets.length ? "FAILED" : "PARTIAL";
                return (
                  <div className="dt-run" key={run.id}>
                    <div className="dt-run-title">Backup · {run.resource}</div>
                    <Badge tone={state === "VERIFIED" ? "ok" : "danger"}>{state}</Badge>
                    <div className="dt-pipeline">
                      {["dump", "gzip", "AES-256-GCM", "SHA-256"].map((step) => (
                        <span key={step} className="ui-row" style={{ gap: "var(--space-1)" }}>
                          <span className="dt-pipe is-done">{step}</span>
                          <span className="dt-pipe-sep" aria-hidden>→</span>
                        </span>
                      ))}
                      {run.targets.map((t) => (
                        <span key={t.target} className={t.status === "FAILED" ? "dt-pipe is-failed" : "dt-pipe is-done"}>
                          {t.target}
                          {t.status === "FAILED" && <span className="ui-sr-only"> failed</span>}
                        </span>
                      ))}
                    </div>
                    <div className="dt-run-meta">
                      <span>sha256:{run.sha}</span>
                      <span>{formatBytes(run.bytes)}</span>
                      <span>{run.at}</span>
                    </div>
                  </div>
                );
              })
            )}
          </Panel>
          <span>
            <Link href="/backups">Open Backup &amp; Recovery</Link>
          </span>
        </div>
      </TabPanel>

      <TabPanel idPrefix="project" id="runbooks" active={tab}>
        <Panel title="Runbooks">
          <p className="t-sm c-muted" style={{ margin: 0, padding: "12px 16px" }}>
            Runbooks for this project, such as rotating a key or restoring a backup, will appear here.
          </p>
        </Panel>
      </TabPanel>

      <TabPanel idPrefix="project" id="history" active={tab}>
        <Panel
          title="History"
          actions={
            <>
              <div className="ui-row ui-wrap" role="group" aria-label="Filter history">
                {HISTORY_FILTERS.map((f) => (
                  <button
                    key={f.label}
                    type="button"
                    className={historyKind === f.kind ? "ui-chip is-on" : "ui-chip"}
                    aria-pressed={historyKind === f.kind}
                    onClick={() => setHistoryKind(f.kind)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <Button size="sm" disabled={shownHistory.length === 0} onClick={() => downloadCsv(p.slug, shownHistory)}>
                Export CSV
              </Button>
            </>
          }
        >
          {shownHistory.length === 0 ? (
            <p className="t-sm c-muted" style={{ margin: 0, padding: "12px 16px" }}>
              {history.length === 0
                ? "Changes to this project's env values, backups and reveals will appear here."
                : "Nothing of this kind yet."}
            </p>
          ) : (
            <div className="ui-scroll">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Who</th>
                    <th>What</th>
                    <th>Environment</th>
                    <th>Fingerprint</th>
                  </tr>
                </thead>
                <tbody>
                  {shownHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="t-codesm c-muted" style={{ whiteSpace: "nowrap" }}>{h.when}</td>
                      <td>
                        <span className="ui-col" style={{ gap: 0 }}>
                          <span className="t-sm">{h.who}</span>
                          <span className="t-codesm c-subtle">{h.via}</span>
                        </span>
                      </td>
                      <td className="t-sm">{h.what}</td>
                      <td>
                        {h.env === "local" || h.env === "preview" || h.env === "production" ? (
                          <Badge env={h.env} />
                        ) : (
                          <span className="c-muted">{h.env ?? "—"}</span>
                        )}
                      </td>
                      <td className="t-codesm c-muted" dir="ltr">{h.fingerprint ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="t-sm c-muted" style={{ margin: 0, padding: "12px 16px" }}>
            Values are never stored here: a fingerprint is the first and last 4 characters of the value&apos;s SHA-256, enough
            to tell versions apart.
          </p>
        </Panel>
      </TabPanel>
    </>
  );
}
