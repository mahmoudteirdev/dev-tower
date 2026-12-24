import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Issues, issuesByProject } from "@/components/project-issues";
import { stripTone } from "@/components/project-status";
import { Alert, Badge, Strip, StripList } from "@/components/ui";
import { requireWorkspace } from "@/lib/access";
import prisma from "@/lib/db";
import { LIST_CAP } from "@/lib/format";
import { atLeast, loadMemberships, readOnlyCheck } from "@/lib/members";
import { formatWhen, loadWorkspace, projectRow } from "@/lib/workspace";
import { MoveProject } from "./MoveProject";
import { ProjectWorkspace } from "./ProjectWorkspace";

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, workspace } = await requireWorkspace();
  const viewer = !atLeast(workspace.role, "DEVELOPER");
  const [ws, events, readOnlyFor, memberships] = await Promise.all([
    loadWorkspace(workspace.id),
    viewer
      ? Promise.resolve([])
      : prisma.projectEvent.findMany({ where: { project: { workspaceId: workspace.id, slug, archivedAt: null } }, orderBy: { createdAt: "desc" }, take: LIST_CAP }),
    readOnlyCheck(workspace),
    loadMemberships(user.id),
  ]);
  const project = ws.projects.find((p) => p.slug === slug);
  if (!project) {
    // An archived project's page is its shutdown report.
    const archived = await prisma.project.findFirst({ where: { slug, workspaceId: workspace.id, archivedAt: { not: null } }, select: { id: true } });
    if (archived) redirect(`/projects/${slug}/shut-down`);
    notFound();
  }

  const now = new Date();
  const readOnly = readOnlyFor(project.id);
  // Moving needs Admin or Owner on both sides.
  const targets = memberships
    .filter((m) => m.workspaceId !== workspace.id && atLeast(m.role, "ADMIN"))
    .map((m) => ({ id: m.workspaceId, name: m.workspace.name }));
  // Counts only for client viewers: the names stay on the server.
  const shown = viewer ? { ...project, env: project.env.map((r) => ({ ...r, key: "" })), driftKeys: project.driftKeys.map(() => "") } : project;
  const runsOn = [project.hosting, ...project.databases, ...project.services].filter((x) => x !== "—").join(", ");
  // The env matrix is the tab below, so drift needs no link; backups is a tab on this page.
  const issues = issuesByProject(ws, viewer)[slug]?.map((x) => ({
    ...x,
    href: x.href === `/projects/${slug}#env` ? undefined : x.href?.replace(`/projects/${slug}#`, "#"),
  }));

  return (
    <>
      <div className="ui-row ui-wrap" style={{ justifyContent: "space-between", gap: 16 }}>
        <div className="ui-col" style={{ gap: 2, minWidth: 0 }}>
          <h1 className="t-title ui-truncate" title={project.name}>
            {project.name}
          </h1>
          <span className="t-sm c-muted">
            {runsOn ? `Runs on ${runsOn}` : "No hosting or databases found yet"}. {!issues && <Badge tone="ok">Healthy</Badge>}
          </span>
        </div>
        <div className="ui-row">
          {atLeast(workspace.role, "ADMIN") && (
            <MoveProject projectId={project.id} name={project.name} targets={targets} />
          )}
          {atLeast(workspace.role, "ADMIN") && (
            <Link className="dt-btn dt-btn-ghost" href={`/projects/${project.slug}/shut-down`}>Shut down project…</Link>
          )}
        </div>
      </div>
      {issues && (
        <StripList label="What this project needs" narrow="minmax(0, 1fr)">
          <Strip tone={stripTone(projectRow(project))}>
            <Issues project={project.name} issues={issues} />
          </Strip>
        </StripList>
      )}
      {readOnly && <Alert tone="warn" title="Read-only" body={`${readOnly} Nothing is deleted; new backups and scans stop.`} />}
      <ProjectWorkspace
        viewer={viewer}
        project={shown}
        history={events.map((e) => ({
          id: e.id,
          when: formatWhen(e.createdAt, now),
          who: e.actor,
          via: e.via,
          what: e.what,
          env: e.environment,
          fingerprint: e.fingerprint,
          kind: e.kind,
        }))}
      />
    </>
  );
}
