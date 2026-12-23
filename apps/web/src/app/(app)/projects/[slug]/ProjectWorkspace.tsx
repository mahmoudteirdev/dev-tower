"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { plural } from "@/components/project-issues";
import { Badge, Button, Pager, Strip, StripList, TabPanel, Tabs, usePages } from "@/components/ui";
import { formatBytes, LIST_CAP } from "@/lib/format";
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
  const pagedHistory = usePages(shownHistory, historyKind ?? "");
  const unreachable = p.dataHosts.filter((d) => d.status !== "HEALTHY").length;

  return (
    <>
      <Tabs idPrefix="project" label="Project sections" items={tabs} active={tab} onChange={(id) => window.location.replace(`#${id}`)} />

      <TabPanel idPrefix="project" id="overview" active={tab}>
        <dl className="ui-dl t-body">
          <dt>Hosting</dt>
          <dd>{p.hosting}, {p.productionUrl ?? "no production URL"}</dd>
          <dt>Databases</dt>
          <dd>
            {p.databases.join(", ") || "None"}
            {p.dataHosts.length > 0 && (unreachable ? <span className="c-warn">, {unreachable} not healthy</span> : ", all healthy at last check")}
          </dd>
          <dt>Env keys</dt>
          <dd>{plural(p.env.length, "key")}, {p.driftKeys.length ? `${p.driftKeys.length} not the same everywhere` : "the same in every environment"}</dd>
        </dl>
      </TabPanel>

      <TabPanel idPrefix="project" id="env" active={tab}>
        <div className="ui-col" style={{ gap: "var(--space-4)" }}>
          <EnvMatrix projectId={p.id} rows={p.env} scanned={p.scanned} />
          {!p.leak && (
            <p className="t-sm c-muted" style={{ margin: 0 }}>
              <code className="dt-code">.gitignore</code> covers every .env file, checked at the last scan ({p.scannedAt}).
            </p>
          )}
        </div>
      </TabPanel>

      <TabPanel idPrefix="project" id="backups" active={tab}>
        <div className="ui-col" style={{ gap: "var(--space-4)" }}>
          {p.backups.runs.length === 0 ? (
            <p className="t-body c-muted" style={{ margin: 0 }}>Backups of this project&apos;s databases appear here after the first run.</p>
          ) : (
            <StripList label="Latest backup of each database" columns="minmax(0, 1.6fr) repeat(3, minmax(0, 1fr)) minmax(0, 1.4fr)" narrow="repeat(2, minmax(0, 1fr))">
              {p.backups.runs.map((run) => {
                const bad = run.targets.filter((t) => t.status === "FAILED").map((t) => t.target);
                const good = run.targets.filter((t) => t.status !== "FAILED").map((t) => t.target);
                // No destination at all means it stopped before the upload.
                const state = !good.length ? "Failed" : bad.length ? "Partial" : "Uploaded";
                return (
                  <Strip key={run.id} tone={state === "Failed" ? "danger-soft" : state === "Partial" ? "warn" : undefined}>
                    <span className="strip-name">{run.resource}</span>
                    <span className="c-muted">{run.at}</span>
                    <span className="c-muted">{run.bytes ? formatBytes(run.bytes) : "No file"}</span>
                    <span className="t-codesm c-muted" title="SHA-256 fingerprint">{run.sha}</span>
                    <span>
                      <Badge tone={state === "Uploaded" ? "ok" : state === "Partial" ? "warn" : "danger"}>{state}</Badge>
                      {good.length > 0 && ` on ${good.join(", ")}`}
                      {bad.length > 0 && `, ${bad.join(", ")} failed`}
                    </span>
                  </Strip>
                );
              })}
            </StripList>
          )}
          <span>
            <Link href="/backups">Open Backup &amp; Recovery</Link>
          </span>
        </div>
      </TabPanel>

      <TabPanel idPrefix="project" id="runbooks" active={tab}>
        <p className="t-body c-muted" style={{ margin: 0 }}>
          Runbooks for this project, such as rotating a key or restoring a backup, will appear here.
        </p>
      </TabPanel>

      <TabPanel idPrefix="project" id="history" active={tab}>
        <div className="ui-col" style={{ gap: 12 }}>
          <div className="ui-row ui-wrap" style={{ gap: "8px 16px" }}>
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
          </div>
          {shownHistory.length === 0 ? (
            <p className="t-body c-muted" style={{ margin: 0 }}>
              {history.length === 0
                ? "Changes to this project's env values, backups and reveals will appear here."
                : "Nothing of this kind yet."}
            </p>
          ) : (
            <div className="ui-scroll">
              <table className="ui-table is-strips" role="table" aria-label="History">
                <thead role="rowgroup">
                  <tr role="row">
                    {["What", "When", "Who", "Environment", "Fingerprint"].map((h) => <th key={h} role="columnheader">{h}</th>)}
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {pagedHistory.rows.map((h) => (
                    <tr key={h.id} role="row">
                      <td role="cell">{h.what}</td>
                      <td role="cell" className="c-muted">{h.when}</td>
                      <td role="cell" className="c-muted">{h.who}, {h.via}</td>
                      <td role="cell" data-label="Environment">{h.env ?? "—"}</td>
                      <td role="cell" data-label="Fingerprint" className="t-codesm c-muted" dir="ltr">{h.fingerprint ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pager {...pagedHistory.pager} label="History" cap={LIST_CAP} />
          <p className="t-sm c-muted" style={{ margin: 0 }}>
            Values are never stored here: a fingerprint is the first and last 4 characters of the value&apos;s SHA-256, enough
            to tell versions apart.
          </p>
        </div>
      </TabPanel>
    </>
  );
}
