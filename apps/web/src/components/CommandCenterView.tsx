import Link from "next/link";
import type { ReactNode } from "react";
import { CopyCommand } from "@/components/CopyCommand";
import { PageHeader } from "@/components/PageHeader";
import { ProjectsTable, type ProjectRowData } from "@/components/ProjectsTable";
import { Alert, Badge, Kpi, Panel } from "@/components/ui";

const SCAN = "dt scan ~/code";

/** What the Command Center shows: the app passes a loaded workspace, the landing page a made-up one. */
export interface CommandCenterData {
  projects: {
    slug: string;
    name: string;
    leak: boolean;
    status: string;
    driftKeys: string[];
    backups: { last: { when: string; failed: boolean } | null; stale: boolean };
  }[];
  rows: ProjectRowData[];
  sharedHosts: { host: string; projects: string[] }[];
  comingUp: { id: string; name: string; days: number }[];
  lastScan: string | null;
  databaseCount: number;
  backups7d: { total: number; verified: number; failed: number };
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

function Code({ children }: { children: ReactNode }) {
  return <code className="dt-code">{children}</code>;
}

/** "5 d", "19 h" or "Expired"; ≤7 days danger, ≤14 warn. */
function dueLabel(days: number) {
  const text = days < 0 ? "Expired" : days < 1 ? `${Math.max(1, Math.round(days * 24))} h` : `${Math.floor(days)} d`;
  const tone = days <= 7 ? "c-danger" : days <= 14 ? "c-warn" : "c-muted";
  return { text, tone };
}

/** The Command Center's content: KPIs, risk radar, coming up and the projects table. */
export function CommandCenterView({ ws, viewer }: { ws: CommandCenterData; viewer: boolean }) {
  const { projects } = ws;
  const issues = projects.filter((p) => p.status !== "HEALTHY");
  const driftProjects = projects.filter((p) => p.driftKeys.length);
  const driftKeyCount = driftProjects.reduce((n, p) => n + p.driftKeys.length, 0);

  // Danger first (leaks, shared hosts), then warn (drift, backups). One action each.
  const risks = [
    ...projects.filter((p) => p.leak).map((p) => (
      <Alert
        key={`leak-${p.slug}`}
        tone="danger"
        title={`Leak · ${p.name}`}
        body={<><Code>.env</Code> is not in <Code>.gitignore</Code>. Add it before your next commit.</>}
        action={<Link className="dt-btn dt-btn-sm" href={`/projects/${p.slug}/leak-response`}>Respond</Link>}
      />
    )),
    ...ws.sharedHosts.map((s) => (
      <Alert
        key={`host-${s.host}`}
        tone="danger"
        title="Shared database host"
        body={<>{s.projects.map((name, i) => <span key={name}>{i > 0 && (i === s.projects.length - 1 ? " and " : ", ")}<Code>{name}</Code></span>)} {s.projects.length === 2 ? "both" : "all"} use <Code>{s.host}</Code>.</>}
        action={<Link className="dt-btn dt-btn-sm" href="/graph">Open graph</Link>}
      />
    )),
    ...driftProjects.map((p) => (
      <Alert
        key={`drift-${p.slug}`}
        tone="warn"
        title={`Drift · ${p.name}`}
        body={
          viewer
            ? <>{plural(p.driftKeys.length, "key")} {p.driftKeys.length === 1 ? "isn't" : "aren't"} the same in every environment.</>
            : p.driftKeys.length === 1
            ? <><Code>{p.driftKeys[0]}</Code> isn&apos;t the same in every environment.</>
            : <><Code>{p.driftKeys[0]}</Code> and {plural(p.driftKeys.length - 1, "more key")} aren&apos;t the same in every environment.</>
        }
        action={viewer ? undefined : <Link className="dt-btn dt-btn-sm" href={`/projects/${p.slug}#env`}>Diff</Link>}
      />
    )),
    ...projects.filter((p) => p.backups.last?.failed || p.backups.stale).map((p) => (
      <Alert
        key={`backup-${p.slug}`}
        tone="warn"
        title={`Backup · ${p.name}`}
        body={p.backups.last?.failed ? `The last backup failed (${p.backups.last.when}).` : "No backup reached a destination in the last 48 hours."}
        action={<Link className="dt-btn dt-btn-sm" href={`/projects/${p.slug}#backups`}>Open backups</Link>}
      />
    )),
  ];
  const hasDanger = projects.some((p) => p.leak) || ws.sharedHosts.length > 0;

  return (
    <>
      <PageHeader
        title="Command Center"
        subtitle={
          ws.lastScan
            ? `Last scan ${ws.lastScan} · ${plural(projects.length, "project")} · ${plural(ws.databaseCount, "database")}`
            : "No scans yet"
        }
        actions={viewer ? undefined : <CopyCommand command={SCAN} label="dt scan" />}
      />

      <div className="ui-kpis">
        <Kpi
          label="Projects healthy"
          value={projects.length ? `${projects.length - issues.length} / ${projects.length}` : "0"}
          hint={issues.length ? <span className="c-warn">{issues.length} need attention</span> : projects.length ? "All healthy" : "No projects yet"}
          href="/projects"
        />
        <Kpi
          label="Databases linked"
          value={ws.databaseCount}
          hint={ws.sharedHosts.length ? <span className="c-danger">{plural(ws.sharedHosts.length, "shared host")}</span> : "None shared"}
          href="/graph"
        />
        <Kpi
          label="Env drift"
          value={plural(driftKeyCount, "key")}
          hint={driftProjects.length ? `across ${plural(driftProjects.length, "project")}` : "All environments match"}
          href={driftProjects.length === 1 ? `/projects/${driftProjects[0]!.slug}#env` : "/projects"}
        />
        <Kpi
          label="Backups verified · 7 d"
          value={ws.backups7d.total ? `${ws.backups7d.verified} / ${ws.backups7d.total}` : "0"}
          hint={
            ws.backups7d.failed ? <span className="c-danger">{plural(ws.backups7d.failed, "failed upload")}</span>
            : ws.backups7d.total ? "All verified"
            : "No backups in 7 days"
          }
          href="/backups"
        />
      </div>

      {projects.length === 0 ? (
        viewer ? (
          <Panel>
            <p className="t-sm c-muted" style={{ margin: 0, padding: "24px 16px" }}>No projects yet. They appear here once someone on the team scans them.</p>
          </Panel>
        ) : (
          <Panel>
            <div className="ui-col" style={{ alignItems: "center", padding: "48px 24px", textAlign: "center" }}>
              <span className="t-sub">
                Run <code className="dt-code">{SCAN}</code> to map your projects
              </span>
              <span className="t-sm c-muted">It finds each project, its hosting and databases, and stores .env values encrypted.</span>
              <CopyCommand command={SCAN} label={SCAN} size="sm" />
            </div>
          </Panel>
        )
      ) : (
        <>
          <Panel
            title="Risk radar"
            actions={risks.length > 0 && <Badge tone={hasDanger ? "danger" : "warn"}>{risks.length} OPEN</Badge>}
          >
            {risks.length ? (
              <div className="ui-col" style={{ padding: 12, gap: 8 }}>{risks}</div>
            ) : (
              <p className="t-sm c-muted" style={{ margin: 0, padding: "12px 16px" }}>
                Nothing needs you right now. Last checked {ws.lastScan}.
              </p>
            )}
          </Panel>

          <Panel
            title="Coming up"
            actions={
              <>
                {ws.comingUp.length > 0 && <Badge tone="warn">{ws.comingUp.length} IN 30 DAYS</Badge>}
                <Link href="/alerts" className="t-sm">All alerts</Link>
              </>
            }
          >
            {ws.comingUp.length ? (
              <div className="ui-col" style={{ padding: "8px 12px", gap: 0 }}>
                {ws.comingUp.map((c) => {
                  const due = dueLabel(c.days);
                  return (
                    <div key={c.id} className="ui-row ui-due">
                      <span className={`t-code ${due.tone}`} style={{ width: 56 }}>{due.text}</span>
                      <span className="t-sm"><Code>{c.name}</Code> {c.days < 0 ? "has expired" : "expires"}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="t-sm c-muted" style={{ margin: 0, padding: "12px 16px" }}>
                Nothing expires in the next 30 days.
              </p>
            )}
          </Panel>

          <section className="dt-panel">
            <ProjectsTable rows={ws.rows} variant="overview" />
          </section>
        </>
      )}
    </>
  );
}
