import { NextResponse } from "next/server";
import { cancelPendingRecoveries } from "@/lib/recovery";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

/** "Not me, cancel" in the app. One click, no step-up: it only takes access away. */
export async function POST(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    await cancelPendingRecoveries(user.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
