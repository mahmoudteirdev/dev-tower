import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { loadSecurityState } from "@/lib/security-gate";

/** Gate step 3: issues 10 single-use recovery codes, shown once. */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const state = await loadSecurityState(session.user.id, session.session.id);
  if (state?.gate.missing.join() !== "RECOVERY_CODES") {
    return NextResponse.json({ error: "Recovery codes aren't the next step." }, { status: 409 });
  }

  const { backupCodes } = await auth.api.generateBackupCodes({ body: {}, headers: request.headers });
  return NextResponse.json({ codes: backupCodes });
}
