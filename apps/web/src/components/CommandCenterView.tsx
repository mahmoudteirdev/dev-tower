import Link from "next/link";
import { CopyCommand } from "@/components/CopyCommand";
import { NoProjects } from "@/components/NoProjects";
import { PageHeader } from "@/components/PageHeader";
import { issuesByProject, plural, type IssueSource } from "@/components/project-issues";
import { needsYou, stripTone } from "@/components/project-status";
import { ProjectsTable, type ProjectRowData } from "@/components/ProjectsTable";
import { Strip, StripList } from "@/components/ui";

/** What the Command Center shows: the app passes a loaded workspace, the landing page a made-up one. */
export interface CommandCenterData extends IssueSource {
  rows: ProjectRowData[];
  comingUp: { id: string; name: string; days: number }[];
  lastScan: string | null;
  databaseCount: number;
  backups7d: { total: number; verified: number; failed: number };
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

const WORST_FIRST = ["danger", "danger-soft", "warn", undefined] as const;

/** The Command Center: how many projects need you, a strip per project, and what expires soon. */
export function CommandCenterView({ ws, viewer, scan }: { ws: CommandCenterData; viewer: boolean; scan: string }) {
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
                {failed ? `${failed} of ${plural(total, "backup upload")} failed` : total ? `${plural(total, "backup copy", "backup copies")} uploaded` : "No backups"}
              </Link>{" "}
              in 7 days.
            </>
          )
        }
        actions={viewer || !rows.length ? undefined : <CopyCommand command={scan} label="dt scan" />}
      />

      {rows.length === 0 ? (
        <NoProjects scan={scan} viewer={viewer} />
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
