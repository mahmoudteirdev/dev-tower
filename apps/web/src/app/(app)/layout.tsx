import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { OfflineBanner } from "@/components/Offline";
import { RecoveryAlert } from "@/components/RecoveryAlert";
import { requireWorkspace } from "@/lib/access";
import { loadAiProviders } from "@/lib/ai-keys";
import prisma from "@/lib/db";
import { loadMemberships } from "@/lib/members";
import { billingState } from "@/lib/plans";
import { pendingRecovery } from "@/lib/recovery";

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
  return (
    <AppShell
      account={{ name: user.name, email: user.email }}
      // The plan that covers this workspace: its owner's.
      workspace={{ name: workspace.name, plan: billingState(workspace.owner).name, count: memberships.length }}
      projects={projects}
      copilot={copilot}
    >
      <OfflineBanner />
      {recovery?.readyAt && <RecoveryAlert readyAt={recovery.readyAt.toISOString()} />}
      {children}
    </AppShell>
  );
}
