import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import prisma from "./db";
import { currentWorkspace } from "./members";
import { loadSecurityState } from "./security-gate";
import { finishDueShutdowns } from "./shutdown";

/**
 * Work that is due finishes here (no scheduler): once per request, before any page reads.
 * Shut downs whose 24 hours are up and accounts whose 7-day deletion grace is over
 * (anyone's: the deleted person won't come back to trigger it). Deleting the user
 * cascades to the workspaces they own and everything in them.
 */
const settleDue = cache(async () => {
  await prisma.user.deleteMany({ where: { deleteAt: { lte: new Date() } } });
  await finishDueShutdowns();
});

/**
 * Who is signed in and where the gate stands, once per request.
 * Null when there is no session.
 */
export const getAccess = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const state = await loadSecurityState(session.user.id, session.session.id);
  return state && { ...state, sessionId: session.session.id };
});

/** For pages behind the gate: sends anyone below AAL2 to sign-in or setup. */
export async function requireAccess() {
  const access = await getAccess();
  // The proxy already turned away visitors with no session cookie, so this one's session ended.
  if (!access) redirect(`/session-ended?next=${encodeURIComponent((await headers()).get("x-dt-path") ?? "/")}`);
  if (!access.gate.allowed) redirect(access.gate.redirectTo ?? "/sign-in");
  await settleDue();
  return access;
}

/** requireAccess plus the workspace the app is showing and the user's role in it. */
export async function requireWorkspace() {
  const access = await requireAccess();
  return { ...access, workspace: await currentWorkspace(access.user.id) };
}
