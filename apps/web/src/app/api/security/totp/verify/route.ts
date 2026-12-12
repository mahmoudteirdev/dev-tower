import { APIError } from "better-auth/api";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";

const MAX_TRIES = 3;
const LOCK_MS = 60_000;

/**
 * Checks a 6-digit TOTP code for the signed-in user and, if it matches, marks
 * this session AAL2. Used for both the gate (first code turns 2FA on) and
 * sign-in. Three wrong codes lock TOTP for 60s.
 */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const { code } = (await request.json().catch(() => ({}))) as { code?: unknown };
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) {
    return NextResponse.json({ error: "Enter the 6-digit code." }, { status: 400 });
  }

  const twoFactor = await prisma.twoFactor.findFirst({
    where: { userId: session.user.id },
    select: { id: true, lockedUntil: true },
  });
  if (!twoFactor) {
    return NextResponse.json({ error: "Set up your authenticator first." }, { status: 409 });
  }
  if (twoFactor.lockedUntil && twoFactor.lockedUntil > new Date()) {
    return locked(twoFactor.lockedUntil);
  }

  let result;
  try {
    result = await auth.api.verifyTOTP({
      body: { code },
      headers: request.headers,
      returnHeaders: true,
    });
  } catch (err) {
    if (!(err instanceof APIError) || err.statusCode !== 401) throw err;
    const { failedVerificationCount } = await prisma.twoFactor.update({
      where: { id: twoFactor.id },
      data: { failedVerificationCount: { increment: 1 } },
      select: { failedVerificationCount: true },
    });
    const failed = failedVerificationCount ?? MAX_TRIES;
    if (failed >= MAX_TRIES) {
      const lockedUntil = new Date(Date.now() + LOCK_MS);
      await prisma.twoFactor.update({
        where: { id: twoFactor.id },
        data: { failedVerificationCount: 0, lockedUntil },
      });
      return locked(lockedUntil);
    }
    const left = MAX_TRIES - failed;
    return NextResponse.json(
      { error: `Code didn't match. ${left} ${left === 1 ? "try" : "tries"} left.`, attemptsLeft: left },
      { status: 400 },
    );
  }

  await prisma.twoFactor.update({
    where: { id: twoFactor.id },
    data: { failedVerificationCount: 0, lockedUntil: null },
  });

  // Turning 2FA on replaces the session (new cookie); mark whichever session
  // the browser holds after this response.
  const setCookies = result.headers.getSetCookie();
  const cookieName = (await auth.$context).authCookies.sessionToken.name;
  const sessionCookie = setCookies.find((c) => c.startsWith(`${cookieName}=`));
  const newToken = sessionCookie
    ? decodeURIComponent(sessionCookie.slice(cookieName.length + 1).split(";")[0]!).split(".")[0]
    : undefined;
  await prisma.session.update({
    where: newToken ? { token: newToken } : { id: session.session.id },
    data: { mfaVerifiedAt: new Date() },
  });

  const response = NextResponse.json({ verified: true });
  for (const c of setCookies) response.headers.append("set-cookie", c);
  return response;
}

function locked(until: Date) {
  return NextResponse.json(
    { error: "Too many tries. Try again in 60 s.", lockedUntil: until.toISOString() },
    { status: 429 },
  );
}
