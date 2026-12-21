import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { cancelPendingRecoveries } from "@/lib/recovery";
import { securityErrorResponse } from "@/lib/security-gate";
import { verifyTotpCode } from "@/lib/step-up";

/**
 * Checks a 6-digit TOTP code for the signed-in user and, if it matches, marks
 * this session AAL2. Used for both the gate (first code turns 2FA on) and
 * sign-in. Shares the 3-tries/60s lock with step-up.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { code } = (await request.json().catch(() => ({}))) as { code?: unknown };
  let headers: Headers;
  try {
    headers = await verifyTotpCode(
      { userId: session.user.id, sessionId: session.session.id, action: "sign-in", headers: request.headers },
      code,
    );
  } catch (err) {
    return securityErrorResponse(err);
  }

  // Turning 2FA on replaces the session (new cookie); mark whichever session
  // the browser holds after this response.
  const setCookies = headers.getSetCookie();
  const cookieName = (await auth.$context).authCookies.sessionToken.name;
  const sessionCookie = setCookies.find((c) => c.startsWith(`${cookieName}=`));
  const newToken = sessionCookie
    ? decodeURIComponent(sessionCookie.slice(cookieName.length + 1).split(";")[0]!).split(".")[0]
    : undefined;
  await prisma.session.update({
    where: newToken ? { token: newToken } : { id: session.session.id },
    data: { mfaVerifiedAt: new Date() },
  });

  // Passkey and 2FA both passed: the owner is here, so a recovery someone started stops.
  await cancelPendingRecoveries(session.user.id);

  const response = NextResponse.json({ verified: true });
  for (const c of setCookies) response.headers.append("set-cookie", c);
  return response;
}
