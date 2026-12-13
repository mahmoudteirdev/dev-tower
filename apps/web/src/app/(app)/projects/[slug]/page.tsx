import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui";
import { requireAccess } from "@/lib/access";
import prisma from "@/lib/db";
import { formatWhen, loadWorkspace } from "@/lib/workspace";
import { ProjectWorkspace } from "./ProjectWorkspace";

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user } = await requireAccess();
  const { projects } = await loadWorkspace(user.id);
  const project = projects.find((p) => p.slug === slug);
  if (!project) {
    // An archived project's page is its shutdown report.
    const archived = await prisma.project.findFirst({ where: { slug, userId: user.id, archivedAt: { not: null } }, select: { id: true } });
    if (archived) redirect(`/projects/${slug}/shut-down`);
    notFound();
  }

  const now = new Date();
  const events = await prisma.projectEvent.findMany({
    where: { projectId: project.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const chain = [project.hosting === "—" ? null : project.hosting, project.databases.join(", "), project.services.join(", ")]
    .filter(Boolean)
    .join(" → ");

  return (
    <>
      <div className="ui-row ui-wrap" style={{ justifyContent: "space-between", gap: 16 }}>
        <div className="ui-col" style={{ gap: 2, minWidth: 0 }}>
          <h1 className="t-title ui-truncate" style={{ fontFamily: "var(--font-mono)" }} title={project.name}>
            {project.name}
          </h1>
          <span className="t-sm c-muted">{chain || "No hosting or databases found yet"}</span>
        </div>
        <div className="ui-row">
          <Badge tone={project.tone}>{project.status}</Badge>
          <Link className="dt-btn dt-btn-ghost" href={`/projects/${project.slug}/shut-down`}>Shut down project…</Link>
        </div>
      </div>
      <ProjectWorkspace
        project={project}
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
