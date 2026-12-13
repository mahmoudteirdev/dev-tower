import { NextResponse } from "next/server";
import { z } from "zod";
import { loadMemberships, setCurrentWorkspace } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

/** Switches the workspace the app shows. Only one the user is a member of. */
export async function POST(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const { workspaceId } = z.object({ workspaceId: z.string().min(1) }).parse(await request.json());
    if (!(await loadMemberships(user.id)).some((m) => m.workspaceId === workspaceId)) {
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }
    await setCurrentWorkspace(workspaceId);
    return NextResponse.json({ workspaceId });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
