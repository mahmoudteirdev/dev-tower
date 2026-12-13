import { requireWorkspace } from "@/lib/access";
import { loadCosts } from "@/lib/costs";
import prisma from "@/lib/db";
import { providerName } from "@/lib/workspace";
import { CostsView, type Tip } from "./CostsView";

const DAY_MS = 86_400_000;

export default async function CostsPage() {
  const { workspace } = await requireWorkspace();
  const now = new Date();
  const [costs, projects, resources] = await Promise.all([
    loadCosts(workspace.id, now),
    prisma.project.findMany({ where: { workspaceId: workspace.id, archivedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.infraResource.findMany({
      where: { links: { some: { project: { workspaceId: workspace.id, archivedAt: null } } } },
      select: { name: true, provider: true, expiresAt: true, links: { select: { project: { select: { name: true } } } } },
    }),
  ]);

  const used = [...new Set(resources.map((r) => providerName(r.provider)))];
  const entered = costs.entries.filter((e) => !e.ended).map((e) => e.provider.toLowerCase());
  // "Neon" entered by hand counts for "Neon Postgres" found by the scan.
  const hasCost = (p: string) => entered.some((e) => p.toLowerCase().startsWith(e) || e.startsWith(p.toLowerCase().split(" ")[0]!));

  // "Worth a look": renewals first, then providers in use with no cost entered. One action each.
  const tips: Tip[] = [
    ...resources
      .filter((r) => r.expiresAt && r.expiresAt.getTime() - now.getTime() <= 30 * DAY_MS)
      .sort((a, b) => a.expiresAt!.getTime() - b.expiresAt!.getTime())
      .map((r): Tip => {
        const days = Math.max(0, Math.ceil((r.expiresAt!.getTime() - now.getTime()) / DAY_MS));
        return {
          title: `${r.name} renews in ${days} ${days === 1 ? "day" : "days"}`,
          why: "Decide now whether to keep it, so it doesn't renew by default.",
          action: { label: "See upcoming", href: "/alerts?tab=upcoming" },
        };
      }),
    ...used
      .filter((p) => !hasCost(p))
      .map((p): Tip => {
        const names = [...new Set(resources.filter((r) => providerName(r.provider) === p).flatMap((r) => r.links.map((l) => l.project.name)))];
        return {
          title: `${p} has no cost entered`,
          why: `${names.slice(0, 2).join(" and ")}${names.length > 2 ? ` and ${names.length - 2} more` : ""} ${names.length === 1 ? "uses" : "use"} it. Add it, even at $0, so the totals are complete.`,
          action: { label: `Add ${p}`, provider: p },
        };
      }),
  ].slice(0, 3);

  // Suggest the providers the user's projects already use.
  const providers = [...new Set([...used, "Vercel", "Cloudflare", "Domains"])];
  return <CostsView costs={costs} projects={projects} providers={providers} tips={tips} />;
}
