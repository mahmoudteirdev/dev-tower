import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

/**
 * Elevates the current session to AAL2 (mfaVerifiedAt) ONLY when the user already has
 * both >= 1 Passkey AND 2FA enabled.
 */
export async function POST(request: Request) {
  try {
    const sessionRes = await auth.api.getSession({ headers: request.headers });
    if (!sessionRes?.user || !sessionRes?.session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [user, passkeyCount] = await Promise.all([
      prisma.user.findUnique({
        where: { id: sessionRes.user.id },
        select: { twoFactorEnabled: true },
      }),
      prisma.passkey.count({ where: { userId: sessionRes.user.id } }),
    ]);

    if (passkeyCount < 1 || !user?.twoFactorEnabled) {
      return NextResponse.json(
        {
          error: "Both Passkey and 2FA must be active before unlocking session.",
          code: "SECURITY_ENROLLMENT_REQUIRED",
          hasPasskey: passkeyCount >= 1,
          has2FA: Boolean(user?.twoFactorEnabled),
        },
        { status: 403 },
      );
    }

    const now = new Date();
    await prisma.session.update({
      where: { id: sessionRes.session.id },
      data: { mfaVerifiedAt: now },
    });

    return NextResponse.json({ verified: true, mfaVerifiedAt: now.toISOString() });
  } catch (err) {
    console.error("[security/verify-session]", err);
    return NextResponse.json({ error: "Failed to verify session" }, { status: 500 });
  }
}
