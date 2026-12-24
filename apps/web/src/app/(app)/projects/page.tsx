import { CopyCommand } from "@/components/CopyCommand";
import { NoProjects } from "@/components/NoProjects";
import { PageHeader } from "@/components/PageHeader";
import { ProjectsTable } from "@/components/ProjectsTable";
import { Strip, StripList } from "@/components/ui";
import Link from "next/link";
import { requireWorkspace } from "@/lib/access";
import prisma from "@/lib/db";
import { atLeast } from "@/lib/members";
import { scanCommand } from "@/lib/scan-command";
import { loadWorkspace, projectRow } from "@/lib/workspace";

export default async function ProjectsPage() {
  const { workspace } = await requireWorkspace();
  const [ws, archived] = await Promise.all([
    loadWorkspace(workspace.id),
    prisma.project.findMany({
      where: { workspaceId: workspace.id, archivedAt: { not: null } },
      orderBy: { archivedAt: "desc" },
      select: { name: true, slug: true, archivedAt: true },
    }),
  ]);
  const viewer = !atLeast(workspace.role, "DEVELOPER");
  const scan = scanCommand(workspace);

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={ws.lastScan ? `Last scan ${ws.lastScan}` : "No scans yet"}
        actions={!viewer && ws.projects.length > 0 && <CopyCommand command={scan} label="dt scan" />}
      />
      {ws.projects.length ? <ProjectsTable rows={ws.projects.map(projectRow)} variant="all" /> : <NoProjects scan={scan} viewer={viewer} />}
      {archived.length > 0 && (
        <section className="ui-col" style={{ gap: 8 }}>
          <h2 className="t-heading">Archived</h2>
          <StripList label="Archived projects" columns="minmax(0, 1fr) auto auto">
            {archived.map((p) => (
              <Strip key={p.slug}>
                <span className="strip-name">{p.name}</span>
                <span className="c-muted">Archived {p.archivedAt!.toISOString().slice(0, 10)}</span>
                <Link href={`/projects/${p.slug}/shut-down`}>Shutdown report</Link>
              </Strip>
            ))}
          </StripList>
        </section>
      )}
    </>
  );
}
