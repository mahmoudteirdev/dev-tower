import { NextResponse } from "next/server";
import { securityErrorResponse } from "@/lib/security-gate";
import { startTotpReplace } from "@/lib/security-settings";
import { requireStepUp } from "@/lib/step-up";

/** Replace the authenticator, step 1: after step-up, a new secret to scan. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { stepUp?: unknown };
    const { user, session } = await requireStepUp(request.headers, "totp.replace", body.stepUp);
    return NextResponse.json(await startTotpReplace(session.id, user.email));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
