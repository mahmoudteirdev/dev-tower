import "server-only";

import type { Prisma } from "@prisma/client";
import { cookies } from "next/headers";
import { cache } from "react";
import prisma from "./db";
import { BILLING_SELECT, billingState, type BillingFields } from "./plans";
import { SecurityGateError } from "./security-gate";

export type Role = "OWNER" | "ADMIN" | "DEVELOPER" | "VIEWER";

export const ROLE_NAMES: Record<Role, string> = { OWNER: "Owner", ADMIN: "Admin", DEVELOPER: "Developer", VIEWER: "Client viewer" };
const RANK: Record<Role, number> = { VIEWER: 0, DEVELOPER: 1, ADMIN: 2, OWNER: 3 };

export function atLeast(role: string, need: Role) {
  return RANK[role as Role] >= RANK[need];
}

/** The workspace the app shows, picked on the Team page. */
export const WORKSPACE_COOKIE = "dt-ws";

/** Shows this workspace from the next request on (route handlers only). */
export async function setCurrentWorkspace(workspaceId: string) {
  (await cookies()).set(WORKSPACE_COOKIE, workspaceId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

const WORKSPACE_INCLUDE = { owner: { select: { id: true, name: true, email: true, deleteAt: true, ...BILLING_SELECT } } } as const;

/** Every user has a Personal workspace; made on first use for accounts created after the migration. */
async function ensurePersonal(userId: string) {
  const id = `ws_${userId}`;
  try {
    await prisma.workspace.upsert({
      where: { id },
      update: {},
      create: { id, name: "Personal", kind: "PERSONAL", ownerId: userId, members: { create: { userId, role: "OWNER" } } },
    });
  } catch (err) {
    // Two first requests at once: the other one made it.
    if ((err as { code?: string }).code !== "P2002") throw err;
  }
}

/** The user's workspaces (Personal first), with their role in each. */
export const loadMemberships = cache(async (userId: string) => {
  const query = () =>
    prisma.workspaceMember.findMany({
      where: { userId },
      include: { workspace: { include: WORKSPACE_INCLUDE } },
      orderBy: { createdAt: "asc" },
    });
  let rows = await query();
  if (!rows.some((r) => r.workspace.kind === "PERSONAL" && r.workspace.ownerId === userId)) {
    await ensurePersonal(userId);
    rows = await query();
  }
  const personal = (r: (typeof rows)[number]) => (r.workspace.kind === "PERSONAL" && r.workspace.ownerId === userId ? 0 : 1);
  return rows.sort((a, b) => personal(a) - personal(b));
});

/** The workspace picked on the Team page (a cookie), else Personal. */
export const currentWorkspace = cache(async (userId: string) => {
  const rows = await loadMemberships(userId);
  const picked = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  const m = rows.find((r) => r.workspaceId === picked) ?? rows[0]!;
  const ws = m.workspace;
  return {
    id: ws.id,
    name: ws.name,
    kind: ws.kind,
    ownerId: ws.ownerId,
    owner: ws.owner,
    role: m.role as Role,
    costBudgetCents: ws.costBudgetCents,
    readOnly: workspaceReadOnly(ws.kind, ws.owner),
  };
});
export type CurrentWorkspace = Awaited<ReturnType<typeof currentWorkspace>>;

/** Client workspaces need the owner's Studio plan; after a downgrade they stay readable. */
export function workspaceReadOnly(kind: string, owner: BillingFields) {
  const b = billingState(owner);
  return kind === "CLIENT" && !b.limits.clientWorkspaces
    ? "Client workspaces need Studio. This one is read-only until the owner upgrades."
    : null;
}

/**
 * Answers why a project of this workspace can't change, or null. On Hobby only the
 * owner's first three projects stay active; the rest keep their last backup and stop
 * new ones. A page can start this before it knows the project's id.
 */
export async function readOnlyCheck(ws: { kind: string; ownerId: string; owner: BillingFields }): Promise<(projectId: string) => string | null> {
  const byWorkspace = workspaceReadOnly(ws.kind, ws.owner);
  if (byWorkspace) return () => byWorkspace;
  const b = billingState(ws.owner);
  const limit = b.limits.projects;
  if (!limit) return () => null;
  const active = await activeProjectIds(ws.ownerId, limit);
  return (projectId) => (active.has(projectId) ? null : `${b.name} includes ${limit} projects. This one is read-only until the owner upgrades.`);
}

export async function readOnlyReason(ws: { kind: string; ownerId: string; owner: BillingFields }, projectId: string) {
  return (await readOnlyCheck(ws))(projectId);
}

async function activeProjectIds(ownerId: string, limit: number) {
  const rows = await prisma.project.findMany({
    where: { workspace: { ownerId, kind: "PERSONAL" }, archivedAt: null },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
}

/** Read-only projects of one workspace, for pages that list them. */
export async function readOnlyProjects(ws: { kind: string; ownerId: string; owner: BillingFields }, projectIds: string[]) {
  const byWorkspace = workspaceReadOnly(ws.kind, ws.owner);
  if (byWorkspace) return new Set(projectIds);
  const limit = billingState(ws.owner).limits.projects;
  if (!limit) return new Set<string>();
  const active = await activeProjectIds(ws.ownerId, limit);
  return new Set(projectIds.filter((id) => !active.has(id)));
}

/**
 * A project the user can reach through a membership, with their role there.
 * Refuses a role below `need`, and changes to a read-only project when `write`.
 */
export async function requireProject(userId: string, where: Prisma.ProjectWhereInput, need: Role, opts: { write?: boolean } = {}) {
  const project = await prisma.project.findFirst({
    where: { ...where, workspace: { members: { some: { userId } } } },
    include: { workspace: { include: { ...WORKSPACE_INCLUDE, members: { where: { userId }, select: { role: true } } } } },
  });
  if (!project) throw new SecurityGateError("Project not found.", 404, "NOT_FOUND");
  const role = project.workspace.members[0]!.role as Role;
  if (!atLeast(role, need)) {
    throw new SecurityGateError(`${ROLE_NAMES[role]}s can't do this in ${project.workspace.name}.`, 403, "ROLE");
  }
  if (opts.write) {
    const reason = await readOnlyReason(project.workspace, project.id);
    if (reason) throw new SecurityGateError(reason, 409, "READ_ONLY");
  }
  return { project, role };
}

/** The current workspace, refusing a role below `need` (and changes to a read-only workspace when `write`). */
export async function requireWorkspaceRole(userId: string, need: Role, opts: { write?: boolean } = {}) {
  const ws = await currentWorkspace(userId);
  if (!atLeast(ws.role, need)) throw new SecurityGateError(`${ROLE_NAMES[ws.role]}s can't do this in ${ws.name}.`, 403, "ROLE");
  if (opts.write && ws.readOnly) throw new SecurityGateError(ws.readOnly, 409, "READ_ONLY");
  return ws;
}

/** Projects in any workspace where the user holds at least `need`: for device tokens (CLI, MCP, mobile), which have no current workspace. */
export function visibleTo(userId: string, need: Role = "VIEWER") {
  const roles = (Object.keys(RANK) as Role[]).filter((r) => atLeast(r, need));
  return { workspace: { members: { some: { userId, role: { in: roles } } } } } satisfies Prisma.ProjectWhereInput;
}

/** Filter for anything under a project the user can see in one workspace. */
export function inWorkspace(workspaceId: string) {
  return { workspaceId, archivedAt: null } satisfies Prisma.ProjectWhereInput;
}

/** Seats in use across the owner's workspaces: members who aren't client viewers, plus pending invites for them. */
export async function seatsUsed(ownerId: string) {
  const [members, invites] = await Promise.all([
    prisma.workspaceMember.findMany({
      where: { workspace: { ownerId }, role: { not: "VIEWER" } },
      select: { userId: true, user: { select: { email: true } } },
    }),
    prisma.workspaceInvite.findMany({
      where: { workspace: { ownerId }, role: { not: "VIEWER" }, acceptedAt: null, cancelledAt: null, expiresAt: { gt: new Date() } },
      select: { email: true },
    }),
  ]);
  const emails = new Set(members.map((m) => m.user.email.toLowerCase()));
  for (const i of invites) emails.add(i.email.toLowerCase());
  return emails.size;
}
