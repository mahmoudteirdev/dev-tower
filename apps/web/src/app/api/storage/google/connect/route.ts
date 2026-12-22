import { NextResponse } from "next/server";
import { requireWorkspaceRole } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";
import { startGoogle } from "@/lib/storage-connect";

/** Step-up, then the address of Google's sign-in page. Also used to reconnect. */
export async function POST(request: Request) {
  try {
    const { stepUp } = (await request.json().catch(() => ({}))) as { stepUp?: unknown };
    // Role first, so a proof isn't spent on something that would be refused anyway.
    const { user } = await requireEnforcedSecurity(request.headers);
    await requireWorkspaceRole(user.id, "ADMIN", { write: true });
    const who = await requireStepUp(request.headers, "storage.connect", stepUp);
    return NextResponse.json({ url: await startGoogle(who) });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
