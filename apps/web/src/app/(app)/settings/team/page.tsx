import { PageHeader } from "@/components/PageHeader";
import { plural } from "@/components/project-issues";
import { requireWorkspace } from "@/lib/access";
import prisma from "@/lib/db";
import { atLeast, loadMemberships, ROLE_NAMES, seatsUsed, type Role } from "@/lib/members";
import { BILLING_SELECT, billingState } from "@/lib/plans";
import { formatWhen } from "@/lib/workspace";
import { SettingsTabs } from "../SettingsTabs";
import { TeamView, type MemberRow, type WorkspaceCard } from "./TeamView";

export const metadata = { title: "Team & workspaces · Dev Tower" };

const DAY_MS = 24 * 3600_000;

export default async function TeamPage() {
  const { user, workspace } = await requireWorkspace();
  const now = new Date();
  const [memberships, me, members, invites, used] = await Promise.all([
    loadMemberships(user.id),
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: BILLING_SELECT }),
    prisma.workspaceMember.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: "asc" },
      include: { user: { select: { name: true, email: true, sessions: { orderBy: { updatedAt: "desc" }, take: 1, select: { updatedAt: true } } } } },
    }),
    prisma.workspaceInvite.findMany({
      where: { workspaceId: workspace.id, acceptedAt: null, cancelledAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: "asc" },
    }),
    seatsUsed(workspace.ownerId),
  ]);
  const counts = await prisma.workspace.findMany({
    where: { id: { in: memberships.map((m) => m.workspaceId) } },
    select: { id: true, _count: { select: { members: true, projects: { where: { archivedAt: null } } } } },
  });
  const count = new Map(counts.map((c) => [c.id, c._count]));

  const workspaces: WorkspaceCard[] = memberships.map((m) => {
    const c = count.get(m.workspaceId);
    const people = c?.members ?? 1;
    return {
      id: m.workspaceId,
      name: m.workspace.name,
      meta: `${plural(c?.projects ?? 0, "project")}, ${people === 1 ? "just you" : `${people} people`}`,
      role: ROLE_NAMES[m.role as Role],
      selected: m.workspaceId === workspace.id,
    };
  });

  const rows: MemberRow[] = [
    ...members.map((m) => {
      const seen = m.user.sessions[0]?.updatedAt;
      return {
        id: m.id,
        kind: "member" as const,
        name: m.userId === user.id ? `${m.user.name} (you)` : m.user.name,
        email: m.user.email,
        role: m.role as Role,
        seen: m.userId === user.id ? "now" : seen ? formatWhen(seen, now) : "—",
        pending: false,
      };
    }),
    ...invites.map((i) => {
      const days = Math.max(1, Math.ceil((i.expiresAt.getTime() - now.getTime()) / DAY_MS));
      return {
        id: i.id,
        kind: "invite" as const,
        name: i.email,
        email: `Invited ${formatWhen(i.createdAt, now)}`,
        role: i.role as Role,
        seen: `Not joined, ${plural(days, "day")} left`,
        pending: true,
      };
    }),
  ];

  const ownerPlan = billingState(workspace.owner);
  return (
    <>
      <SettingsTabs active="team" />
      <PageHeader
        title={`${plural(members.length, "person", "people")} in ${workspace.name}`}
        subtitle={invites.length > 0 ? `${plural(invites.length, "invite")} waiting` : undefined}
      />
      <TeamView
        workspaces={workspaces}
        current={{ name: workspace.name, readOnly: workspace.readOnly }}
        members={rows}
        canManage={atLeast(workspace.role, "ADMIN")}
        seats={{ used, total: ownerPlan.seats, ownerIsMe: workspace.ownerId === user.id, ownerOnStudio: ownerPlan.plan === "STUDIO" }}
        canCreateClient={billingState(me).limits.clientWorkspaces}
      />
    </>
  );
}
