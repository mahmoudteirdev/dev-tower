import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { loadSecurityState } from "@/lib/security-gate";

/** Gate step 3 done: the user confirmed they saved the codes, which opens the app. */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const state = await loadSecurityState(session.user.id, session.session.id);
  if (state?.gate.missing.join() !== "RECOVERY_CODES") {
    return NextResponse.json({ error: "Recovery codes aren't the next step." }, { status: 409 });
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { recoveryCodesSavedAt: new Date() },
  });
  return NextResponse.json({ saved: true });
}
