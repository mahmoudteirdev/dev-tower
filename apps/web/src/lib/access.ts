import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import { loadSecurityState } from "./security-gate";
import { finishDueShutdowns } from "./shutdown";

/** Shut downs whose 24 hours are up finish here (no scheduler): once per request, before any page reads. */
const settleDue = cache((userId: string) => finishDueShutdowns(userId));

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
  if (!access) redirect("/sign-in");
  if (!access.gate.allowed) redirect(access.gate.redirectTo ?? "/sign-in");
  await settleDue(access.user.id);
  return access;
}
