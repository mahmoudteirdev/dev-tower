import { NextResponse } from "next/server";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { confirmTotpReplace } from "@/lib/security-settings";

/** Replace the authenticator, step 2: a code from the new app switches over. */
export async function POST(request: Request) {
  try {
    const { user, session } = await requireEnforcedSecurity(request.headers);
    const body = (await request.json().catch(() => ({}))) as { code?: unknown };
    await confirmTotpReplace(user, session.id, body.code);
    return NextResponse.json({ replaced: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
