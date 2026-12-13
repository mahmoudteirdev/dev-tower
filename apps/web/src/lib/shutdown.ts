import "server-only";

import prisma from "./db";
import { consoleFor, isSecret } from "./leaks";
import { providerName } from "./workspace";

/**
 * Shutting a project down. Dev Tower has no provider APIs, so provider deletes
 * are a checklist with links. What Dev Tower does itself runs 24 hours after
 * scheduling, the next time the workspace loads: erase the project's secrets,
 * end its costs and archive it. The final backup stays.
 */

export type Choice = "DELETE" | "KEEP" | "ARCHIVE";

export interface ShutdownItem {
  id: string;
  name: string;
  kind: string;
  note: string;
  /** Set when shared with another project: always kept. */
  shared: string | null;
  options: Choice[];
  console: { name: string; url: string } | null;
}

const CONSOLE_BY_PROVIDER: Record<string, { name: string; url: string }> = {
  neon: { name: "Neon", url: "https://console.neon.tech" },
  supabase: { name: "Supabase", url: "https://supabase.com/dashboard/projects" },
  upstash: { name: "Upstash", url: "https://console.upstash.com" },
  vercel: { name: "Vercel", url: "https://vercel.com/dashboard" },
  cloudflare: { name: "Cloudflare", url: "https://dash.cloudflare.com" },
  resend: { name: "Resend", url: "https://resend.com/domains" },
};

export async function loadShutdownProject(workspaceId: string, slug: string) {
  return prisma.project.findFirst({
    where: { slug, workspaceId },
    include: {
      shutdown: true,
      resourceLinks: { include: { resource: { include: { links: { include: { project: { select: { name: true, archivedAt: true, workspaceId: true } } } } } } } },
      environments: { include: { secrets: { select: { key: true, redactedView: true } } } },
      costItems: { where: { until: null } },
    },
  });
}
type ShutdownProject = NonNullable<Awaited<ReturnType<typeof loadShutdownProject>>>;

/** What the project uses, each with the choices it allows. */
export function shutdownItems(p: ShutdownProject): ShutdownItem[] {
  const items: ShutdownItem[] = [];
  if (p.hostingPlatform !== "unknown") {
    items.push({
      id: "hosting",
      name: p.vercelProjectId ?? p.name,
      kind: `${providerName(p.hostingPlatform)} project`,
      note: p.productionUrl ? `Serves ${p.productionUrl}` : "Where the app is deployed",
      shared: null,
      options: ["DELETE", "KEEP"],
      console: CONSOLE_BY_PROVIDER[p.hostingPlatform.toLowerCase()] ?? null,
    });
  }
  const seen = new Set<string>();
  for (const l of p.resourceLinks) {
    if (seen.has(l.resourceId)) continue;
    seen.add(l.resourceId);
    const r = l.resource;
    // Projects in other workspaces aren't named here: this workspace's members can't see them.
    const others = [...new Set(r.links.filter((x) => x.projectId !== p.id && !x.project.archivedAt).map((x) => (x.project.workspaceId === p.workspaceId ? x.project.name : "a project in another workspace")))];
    items.push({
      id: r.id,
      name: r.name,
      kind: `${providerName(r.provider)} ${r.kind}`,
      note: others.length ? `Shared with ${others.join(" and ")}. Kept: deleting it would break ${others.length === 1 ? "that app" : "those apps"}.` : r.host,
      shared: others.length ? others.join(", ") : null,
      options: others.length ? ["KEEP"] : ["DELETE", "KEEP"],
      console: CONSOLE_BY_PROVIDER[r.provider.toLowerCase()] ?? null,
    });
  }
  if (p.repoUrl) {
    items.push({
      id: "repo",
      name: p.repoUrl.replace(/^https?:\/\/(www\.)?/, ""),
      kind: "Git repo",
      note: "Archiving makes it read-only. History stays.",
      shared: null,
      options: ["ARCHIVE", "KEEP"],
      console: { name: "the repo", url: `${p.repoUrl.replace(/\/$/, "")}/settings` },
    });
  }
  return items;
}

/** The saved choice, or the default: keep anything shared, otherwise the first option. */
export function choiceFor(item: ShutdownItem, saved: Record<string, Choice>): Choice {
  if (item.shared) return "KEEP";
  return saved[item.id] && item.options.includes(saved[item.id]!) ? saved[item.id]! : item.options[0]!;
}

/** Secrets that must be revoked at the provider: all of them except keys of resources that are kept. */
export function keysToRevoke(p: ShutdownProject, items: ShutdownItem[], saved: Record<string, Choice>) {
  const kept = new Map(
    p.resourceLinks
      .filter((l) => {
        const item = items.find((i) => i.id === l.resourceId);
        return item && choiceFor(item, saved) === "KEEP";
      })
      .map((l) => [l.envKey, l.resource.name]),
  );
  const keys = new Map<string, string>();
  for (const e of p.environments) {
    if (!["local", "preview", "production"].includes(e.name)) continue;
    for (const s of e.secrets) if (isSecret(s.redactedView) && !keys.has(s.key)) keys.set(s.key, s.redactedView);
  }
  return [...keys]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, view]) => ({ key, keptWith: kept.get(key) ?? null, console: consoleFor(key, view) }));
}

/** Runs every shut down whose 24 hours are up, in any workspace. Called when a page loads (there's no scheduler). */
export async function finishDueShutdowns() {
  const due = await prisma.shutdown.findMany({
    where: { completedAt: null, scheduledFor: { lte: new Date() }, project: { archivedAt: null } },
    include: { project: { select: { id: true, name: true } } },
  });
  for (const s of due) {
    const now = new Date();
    // Claim it first, so two requests arriving together don't both run it.
    const { count: claimed } = await prisma.shutdown.updateMany({ where: { id: s.id, completedAt: null }, data: { completedAt: now } });
    if (!claimed) continue;
    const { count } = await prisma.encryptedSecret.deleteMany({ where: { environment: { projectId: s.projectId } } });
    await prisma.$transaction([
      // Leak responses kept encrypted copies of leaked values for testing; they go too.
      prisma.leakKey.updateMany({ where: { incident: { projectId: s.projectId } }, data: { leakedVals: [] } }),
      prisma.leakIncident.updateMany({ where: { projectId: s.projectId, status: "OPEN" }, data: { status: "RESOLVED", resolvedAt: now } }),
      prisma.costItem.updateMany({ where: { projectId: s.projectId, until: null }, data: { until: now } }),
      // Raw SQL so updatedAt (the last scan time) stays as it was.
      prisma.$executeRaw`update dt_project set "archivedAt" = ${now} where id = ${s.projectId}`,
      prisma.shutdown.update({ where: { id: s.id }, data: { completedAt: now, step: 5 } }),
      prisma.projectEvent.create({
        data: {
          projectId: s.projectId,
          actor: "Dev Tower",
          via: "shut down",
          kind: "SECURITY",
          what: `Archived ${s.project.name}: ${count} secret ${count === 1 ? "value" : "values"} erased, final backup kept for ${s.keepFor}`,
        },
      }),
    ]);
  }
}
