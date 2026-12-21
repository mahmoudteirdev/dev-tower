import "server-only";

import prisma from "./db";
import { loadWorkspace } from "./workspace";

export interface FirstRunState {
  /** The user's CLI: never signed in, signed in now, or its token ended. */
  cli: "NONE" | "ACTIVE" | "ENDED";
  /** Null until the first project arrives. */
  found: { title: string; body: string } | null;
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (parts: string[]) => (parts.length < 2 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`);

/** Where someone is on the way to their first scan, from what the server really knows. */
export async function firstRunState(userId: string, workspaceId: string): Promise<FirstRunState> {
  const [tokens, projects] = await Promise.all([
    prisma.deviceToken.findMany({ where: { userId, kind: "CLI" }, select: { revokedAt: true, expiresAt: true } }),
    prisma.project.count({ where: { workspaceId, archivedAt: null } }),
  ]);
  const now = new Date();
  const active = tokens.some((t) => !t.revokedAt && (!t.expiresAt || t.expiresAt > now));
  return { cli: active ? "ACTIVE" : tokens.length ? "ENDED" : "NONE", found: projects ? await summary(workspaceId) : null };
}

/** "Found 6 projects, 9 databases and 2 problems", and what the problems are. */
async function summary(workspaceId: string) {
  const ws = await loadWorkspace(workspaceId);
  const leaks = ws.projects.filter((p) => p.leak).length;
  const drift = ws.projects.filter((p) => p.driftKeys.length).length;
  const problems = leaks + ws.sharedHosts.length + drift;
  const what = [
    leaks && `${count(leaks, "project")} with a .env that Git doesn’t ignore`,
    ws.sharedHosts.length && count(ws.sharedHosts.length, "shared database host"),
    drift && `${count(drift, "project")} whose environments differ`,
  ].filter((s): s is string => !!s);
  return {
    title: `Found ${list([count(ws.projects.length, "project"), count(ws.databaseCount, "database"), ...(problems ? [count(problems, "problem")] : [])])}`,
    body: problems ? `${list(what)}. Start there.` : "No problems found. Your map is ready.",
  };
}
