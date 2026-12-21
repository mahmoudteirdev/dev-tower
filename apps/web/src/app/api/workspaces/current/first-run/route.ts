import { NextResponse } from "next/server";
import { firstRunState } from "@/lib/first-run";
import { atLeast, currentWorkspace } from "@/lib/members";
import { requireEnforcedSecurity, SecurityGateError, securityErrorResponse } from "@/lib/security-gate";

/** Polled by the first-run screen until the first scan arrives. */
export async function GET(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const workspace = await currentWorkspace(user.id);
    if (!atLeast(workspace.role, "DEVELOPER")) throw new SecurityGateError("Client viewers don’t scan projects.", 403, "FORBIDDEN");
    return NextResponse.json(await firstRunState(user.id, workspace.id));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
