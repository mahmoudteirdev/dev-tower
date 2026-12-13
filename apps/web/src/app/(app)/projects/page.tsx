import { CopyCommand } from "@/components/CopyCommand";
import { PageHeader } from "@/components/PageHeader";
import { ProjectsTable } from "@/components/ProjectsTable";
import { Panel } from "@/components/ui";
import Link from "next/link";
import { requireWorkspace } from "@/lib/access";
import prisma from "@/lib/db";
import { loadWorkspace, projectRow } from "@/lib/workspace";

export default async function ProjectsPage() {
  const { workspace } = await requireWorkspace();
  const ws = await loadWorkspace(workspace.id);
  const n = ws.projects.length;
  const archived = await prisma.project.findMany({
    where: { workspaceId: workspace.id, archivedAt: { not: null } },
    orderBy: { archivedAt: "desc" },
    select: { name: true, slug: true, archivedAt: true },
  });

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={
          ws.lastScan
            ? `${n} ${n === 1 ? "project" : "projects"} · ${ws.databaseCount} ${ws.databaseCount === 1 ? "database" : "databases"} · last scan ${ws.lastScan}`
            : "No scans yet"
        }
        actions={<CopyCommand command="dt scan ~/code" label="dt scan" />}
      />
      {n === 0 ? (
        <Panel>
          <div className="ui-col" style={{ alignItems: "center", padding: "48px 24px", textAlign: "center" }}>
            <span className="t-sub">
              Run <code className="dt-code">dt scan ~/code</code> to map your projects
            </span>
            <CopyCommand command="dt scan ~/code" label="dt scan ~/code" size="sm" />
          </div>
        </Panel>
      ) : (
        <section className="dt-panel">
          <ProjectsTable rows={ws.projects.map(projectRow)} variant="all" />
        </section>
      )}
      {archived.length > 0 && (
        <Panel title="Archived">
          <ul className="ui-col" style={{ listStyle: "none", margin: 0, padding: "8px 16px", gap: 8 }}>
            {archived.map((p) => (
              <li key={p.slug} className="ui-row">
                <code className="t-code">{p.name}</code>
                <span className="t-sm c-muted">archived {p.archivedAt!.toISOString().slice(0, 10)}</span>
                <Link className="t-sm" style={{ marginLeft: "auto" }} href={`/projects/${p.slug}/shut-down`}>Shutdown report</Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
