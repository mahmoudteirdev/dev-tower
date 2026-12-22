import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { securityEmail, securityEvent } from "@/lib/devices";
import { securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

/** 10 new recovery codes after step-up; the old ones stop working. Shown once. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { stepUp?: unknown };
    const { user, session } = await requireStepUp(request.headers, "recovery.regenerate", body.stepUp);
    const { backupCodes } = await auth.api.generateBackupCodes({ body: {}, headers: request.headers });
    await securityEvent(user.id, session.id, "RECOVERY_CODES_NEW", "recovery.regenerate");
    securityEmail(user.email, "You have new recovery codes", "10 new recovery codes were created for your Dev Tower account. The old ones stopped working. If that wasn't you, sign in and check Settings › Security.");
    return NextResponse.json({ codes: backupCodes });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
