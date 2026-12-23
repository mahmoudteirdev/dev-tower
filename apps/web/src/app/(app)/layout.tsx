import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { OfflineBanner } from "@/components/Offline";
import { RecoveryAlert } from "@/components/RecoveryAlert";
import { requireWorkspace } from "@/lib/access";
import { loadAiProviders } from "@/lib/ai-keys";
import { countOpen } from "@/lib/alerts";
import prisma from "@/lib/db";
import { atLeast, loadMemberships } from "@/lib/members";
import { billingState } from "@/lib/plans";
import { pendingRecovery } from "@/lib/recovery";
import { scanCommand } from "@/lib/scan-command";

/** Every page in this group is behind the AAL2 gate and shares one shell. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, workspace } = await requireWorkspace();
  const [projects, memberships, ai, recovery] = await Promise.all([
    prisma.project.findMany({
      where: { workspaceId: workspace.id, archivedAt: null },
      select: { name: true, slug: true },
      orderBy: { name: "asc" },
    }),
    loadMemberships(user.id),
    loadAiProviders(user.id),
    pendingRecovery(user.id),
  ]);
  const copilot = ai
    .filter((p) => p.source)
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
    .map((p) => ({ id: p.id, name: p.name }));
  // Not awaited: the numbers arrive after the page, and the page works without them.
  const counts = countOpen(user.id, workspace.id).catch((err) => {
    console.error("[dev-tower] sidebar counts failed", err);
    return {};
  });
  return (
    <AppShell
      account={{ name: user.name, email: user.email }}
      // The plan that covers this workspace: its owner's.
      workspace={{ name: workspace.name, plan: billingState(workspace.owner).name, count: memberships.length }}
      projects={projects}
      copilot={copilot}
      counts={counts}
      scan={atLeast(workspace.role, "DEVELOPER") ? scanCommand(workspace) : undefined}
    >
      <OfflineBanner />
      {recovery?.readyAt && <RecoveryAlert readyAt={recovery.readyAt.toISOString()} />}
      {children}
    </AppShell>
  );
}
