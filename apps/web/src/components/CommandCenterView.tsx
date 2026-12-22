import Link from "next/link";
import type { ReactNode } from "react";
import { CopyCommand } from "@/components/CopyCommand";
import { NoProjects } from "@/components/NoProjects";
import { PageHeader } from "@/components/PageHeader";
import { needsYou, stripTone } from "@/components/project-status";
import { ProjectsTable, type ProjectIssue, type ProjectRowData } from "@/components/ProjectsTable";
import { Strip, StripList } from "@/components/ui";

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

/** When it expires, in words. Expired is filled red, 7 days or less tinted red, 14 or less yellow. */
function due(days: number) {
  const text =
    days < 0 ? "Expired"
    : days < 1 ? `Expires in ${plural(Math.max(1, Math.round(days * 24)), "hour")}`
    : `Expires in ${plural(Math.floor(days), "day")}`;
  const tone = days < 0 ? "danger" : days <= 7 ? "danger-soft" : days <= 14 ? "warn" : undefined;
  return { text, tone } as const;
}

/** What each project needs, worst first: leak, shared host, drift, backup. */
function issuesByProject({ projects, sharedHosts }: CommandCenterData, viewer: boolean) {
  const out: Record<string, ProjectIssue[]> = {};
  for (const p of projects) {
    const issues: ProjectIssue[] = [];
    if (p.leak) {
      issues.push({ text: <><Code>.env</Code> isn&apos;t in <Code>.gitignore</Code></>, action: "Respond", href: `/projects/${p.slug}/leak-response` });
    }
    for (const s of sharedHosts.filter((h) => h.projects.includes(p.name))) {
      const others = s.projects.filter((name) => name !== p.name);
      issues.push({ text: <>Shares <Code>{s.host}</Code> with {others.join(", ")}</>, action: "Open graph", href: "/graph" });
    }
    const n = p.driftKeys.length;
    if (n) {
      const one = n === 1;
      issues.push({
        // Client viewers get counts, never key names.
        text: viewer
          ? `${plural(n, "key")} ${one ? "isn't" : "aren't"} the same in every environment`
          : <><Code>{p.driftKeys[0]}</Code>{one ? " isn't" : ` and ${plural(n - 1, "more key")} aren't`} the same in every environment</>,
        action: "Diff",
        href: viewer ? undefined : `/projects/${p.slug}#env`,
      });
    }
    if (p.backups.last?.failed || p.backups.stale) {
      issues.push({
        text: p.backups.last?.failed ? `The last backup failed (${p.backups.last.when})` : "No backup reached a destination in the last 48 hours",
        action: "Open backups",
        href: `/projects/${p.slug}#backups`,
      });
    }
    if (issues.length) out[p.slug] = issues;
  }
  return out;
}

const WORST_FIRST = ["danger", "danger-soft", "warn", undefined] as const;

/** The Command Center: how many projects need you, a strip per project, and what expires soon. */
export function CommandCenterView({ ws, viewer }: { ws: CommandCenterData; viewer: boolean }) {
  const waiting = ws.rows.filter(needsYou).length;
  const rows = [...ws.rows].sort((a, b) => WORST_FIRST.indexOf(stripTone(a)) - WORST_FIRST.indexOf(stripTone(b)));
  const { total, failed } = ws.backups7d;

  return (
    <>
      <PageHeader
        title={
          !rows.length ? "No projects yet"
          : waiting ? `${plural(waiting, "project")} ${waiting === 1 ? "needs" : "need"} you`
          : "Nothing needs you right now"
        }
        subtitle={
          rows.length > 0 && (
            <>
              {plural(rows.length, "project")} and <Link href="/graph">{plural(ws.databaseCount, "database")}</Link>, scanned {ws.lastScan}.{" "}
              <Link href="/backups" className={failed ? "c-danger" : undefined}>
                {failed ? `${failed} of ${plural(total, "backup upload")} failed` : total ? `${plural(total, "backup")} verified` : "No backups"}
              </Link>{" "}
              in 7 days.
            </>
          )
        }
        actions={viewer || !rows.length ? undefined : <CopyCommand command={SCAN} label="dt scan" />}
      />

      {rows.length === 0 ? (
        <NoProjects viewer={viewer} />
      ) : (
        <>
          <ProjectsTable rows={rows} variant="overview" issues={issuesByProject(ws, viewer)} />

          <section className="ui-col" style={{ gap: 8 }}>
            <div className="ui-row ui-wrap" style={{ gap: 16 }}>
              <h2 className="t-heading">Coming up</h2>
              <Link href="/alerts" className="t-sm">All alerts</Link>
            </div>
            {ws.comingUp.length ? (
              <StripList label="Expiring in the next 30 days" columns="minmax(0, 1fr) auto">
                {ws.comingUp.map((c) => {
                  const { text, tone } = due(c.days);
                  return (
                    <Strip key={c.id} tone={tone}>
                      <span className="strip-name">{c.name}</span>
                      <span>{text}</span>
                    </Strip>
                  );
                })}
              </StripList>
            ) : (
              <p className="t-body c-muted" style={{ margin: 0 }}>Nothing expires in the next 30 days.</p>
            )}
          </section>
        </>
      )}
    </>
  );
}
