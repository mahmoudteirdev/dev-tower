import { evaluateSecurityGate } from "@dev-tower/core";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

export async function GET(request: Request) {
  try {
    const sessionRes = await auth.api.getSession({ headers: request.headers });
    if (!sessionRes?.user || !sessionRes?.session) {
      return NextResponse.json({
        authenticated: false,
        hasPasskey: false,
        has2FA: false,
        isMfaVerified: false,
        code: "UNAUTHORIZED",
      });
    }

    const [user, passkeys, dbSession] = await Promise.all([
      prisma.user.findUnique({
        where: { id: sessionRes.user.id },
        select: { id: true, email: true, name: true, twoFactorEnabled: true, recoveryCodesSavedAt: true },
      }),
      prisma.passkey.findMany({
        where: { userId: sessionRes.user.id },
        select: { id: true, name: true, deviceType: true, createdAt: true },
      }),
      prisma.session.findUnique({
        where: { id: sessionRes.session.id },
        select: { mfaVerifiedAt: true },
      }),
    ]);

    const gate = evaluateSecurityGate({
      passkeyCount: passkeys.length,
      twoFactorEnabled: Boolean(user?.twoFactorEnabled),
      mfaVerifiedAt: dbSession?.mfaVerifiedAt ?? null,
      recoveryCodesSaved: Boolean(user?.recoveryCodesSavedAt),
    });

    return NextResponse.json({
      authenticated: true,
      user,
      passkeys,
      ...gate,
    });
  } catch (err) {
    console.error("[security/status]", err);
    return NextResponse.json({ error: "Failed to inspect security status" }, { status: 500 });
  }
}
