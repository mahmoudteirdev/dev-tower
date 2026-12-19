import { NextResponse } from "next/server";
import { newPasskeyGrant } from "@/lib/auth";
import { securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

/** Step-up, then the browser may register one more Passkey in the next 5 minutes. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { stepUp?: unknown };
    const { session } = await requireStepUp(request.headers, "passkey.add", body.stepUp);
    await newPasskeyGrant(session.id);
    return NextResponse.json({ granted: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
