import { passkey } from "@better-auth/passkey";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthEndpoint, createAuthMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { emailOTP, twoFactor } from "better-auth/plugins";
import { z } from "zod";
import prisma from "./db";
import { securityEmail } from "./devices";
import { emailMode, sendEmail } from "./email";
import { cancelPendingRecoveries, lockOutOldAccess, redeemRecoveryCode } from "./recovery";

export function getTrustedOrigins(): string[] {
  const candidates = [
    ...(process.env.NODE_ENV === "production" ? [] : ["http://localhost:3000", "http://127.0.0.1:3000"]),
    process.env.BETTER_AUTH_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
  ];
  const origins = new Set<string>();
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      origins.add(new URL(raw).origin);
    } catch {
      // ignore invalid URL
    }
  }
  return Array.from(origins);
}

/** WebAuthn relying party; step-up (lib/step-up) checks Passkeys against the same one. */
export const passkeyRpID = process.env.WEBAUTHN_RP_ID || "localhost";

/**
 * /recover: email + one recovery code gets a lost-Passkey owner back in. The old
 * Passkeys and sessions end, and this session counts as 2FA-verified, so the
 * gate's only remaining step is enrolling a new Passkey. Lives here because only
 * an auth endpoint can set the session cookie.
 */
const recoverWithCode = {
  id: "dev-tower-recover",
  endpoints: {
    recoverWithCode: createAuthEndpoint(
      "/recover/code",
      { method: "POST", body: z.object({ email: z.string().max(320), code: z.string().max(64) }) },
      async (ctx) => {
        const result = await redeemRecoveryCode(ctx.body.email, ctx.body.code, ctx.context.secretConfig);
        if (!result.ok) {
          if (result.reason === "LOCKED") {
            const minutes = Math.max(1, Math.ceil((result.retryAt.getTime() - Date.now()) / 60_000));
            throw new APIError("TOO_MANY_REQUESTS", { message: `Too many wrong codes. Try again in ${minutes} min.`, code: "RECOVERY_LOCKED" });
          }
          throw new APIError("BAD_REQUEST", {
            message: `That code isn’t valid or was already used. ${result.attemptsLeft} ${result.attemptsLeft === 1 ? "attempt" : "attempts"} left.`,
            code: "RECOVERY_CODE_WRONG",
          });
        }
        const user = await ctx.context.internalAdapter.findUserById(result.userId);
        if (!user) throw new APIError("BAD_REQUEST", { message: "That code isn’t valid or was already used.", code: "RECOVERY_CODE_WRONG" });
        await lockOutOldAccess(user.id, user.email, result.codesLeft);
        await cancelPendingRecoveries(user.id);
        const session = await ctx.context.internalAdapter.createSession(user.id);
        await prisma.session.update({ where: { id: session.id }, data: { mfaVerifiedAt: new Date() } });
        await setSessionCookie(ctx, { session, user });
        return ctx.json({ codesLeft: result.codesLeft });
      },
    ),
  },
} satisfies BetterAuthPlugin;

/** Better Auth answers "sent" even when sending throws, so the hook below looks here. */
const unsentCodes = new WeakSet<Request>();

export const auth = betterAuth({
  baseURL:
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3000"),
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  trustedOrigins: getTrustedOrigins(),
  // No passwords anywhere: new accounts start with an emailed code, and every
  // later sign-in is Passkey + TOTP.
  emailAndPassword: { enabled: false },
  // The browser never talks to the 2FA endpoints. Our own routes under
  // /api/security call them server-side, so they can enforce what Better Auth
  // doesn't for signed-in sessions: 3 wrong codes lock TOTP for 60s, and an
  // enrolled user who hasn't passed TOTP this session can't reset or read it.
  disabledPaths: [
    "/two-factor/enable",
    "/two-factor/disable",
    "/two-factor/get-totp-uri",
    "/two-factor/verify-totp",
    "/two-factor/send-otp",
    "/two-factor/verify-otp",
    "/two-factor/verify-backup-code",
    "/two-factor/generate-backup-codes",
    // Removing a Passkey needs step-up: only /api/security/passkeys does it.
    "/passkey/delete-passkey",
  ],
  rateLimit: {
    enabled: true,
    // Shared by every server: on Vercel each one has its own short-lived memory.
    storage: "database",
    customRules: {
      "/email-otp/send-verification-otp": { window: 60, max: 3 },
      "/sign-in/email-otp": { window: 60, max: 5 },
      "/recover/code": { window: 60, max: 10 },
    },
  },
  hooks: {
    // An emailed code only opens accounts that have no Passkey yet (sign-up,
    // or finishing an interrupted setup). Otherwise email access alone would
    // stand in for the Passkey.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/passkey/generate-register-options" || ctx.path === "/passkey/verify-registration") {
        return requirePasskeyGrant(ctx, ctx.path === "/passkey/verify-registration");
      }
      if (ctx.path !== "/email-otp/send-verification-otp" && ctx.path !== "/sign-in/email-otp") {
        return;
      }
      if (ctx.path === "/email-otp/send-verification-otp" && emailMode() === "off") {
        throw new APIError("SERVICE_UNAVAILABLE", { message: "New accounts can’t be created yet: this server can’t send email.", code: "EMAIL_OFF" });
      }
      const email = typeof ctx.body?.email === "string" ? ctx.body.email.trim().toLowerCase() : "";
      if (!email) return;
      const passkeys = await prisma.passkey.count({ where: { user: { email } } });
      if (passkeys > 0) {
        throw new APIError("FORBIDDEN", {
          message: "This email already has a Passkey. Sign in with it instead.",
          code: "PASSKEY_ACCOUNT",
        });
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (isAPIError(ctx.context.returned)) return;
      if (ctx.request && unsentCodes.has(ctx.request)) {
        throw new APIError("BAD_GATEWAY", { message: "The code couldn’t be sent. Try again in a minute.", code: "EMAIL_FAILED" });
      }
      // Signing out on purpose isn't "your session ended" (the flag is the proxy's).
      if (ctx.path === "/sign-out") ctx.setCookie("dt-seen", "", { path: "/", maxAge: 0 });
      if (ctx.path === "/passkey/verify-authentication") {
        const id = (ctx.body as { response?: { id?: unknown } } | undefined)?.response?.id;
        if (typeof id === "string") await prisma.passkey.updateMany({ where: { credentialID: id }, data: { lastUsedAt: new Date() } });
      }
      if (ctx.path === "/passkey/verify-registration") {
        const added = ctx.context.returned as { userId?: string; name?: string | null } | undefined;
        if (!added?.userId) return;
        const user = await prisma.user.findUnique({ where: { id: added.userId }, select: { email: true, _count: { select: { passkeys: true } } } });
        await prisma.securityEvent.create({ data: { userId: added.userId, kind: "PASSKEY_ADDED", action: "passkey.add" } });
        if (user && user._count.passkeys > 1) {
          securityEmail(user.email, "A Passkey was added", `The Passkey "${added.name || "Passkey"}" can now sign in to your Dev Tower account. If that wasn't you, sign in and check Settings › Security.`);
        }
      }
    }),
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  plugins: [
    passkey({
      rpID: passkeyRpID,
      rpName: process.env.WEBAUTHN_RP_NAME || "Dev Tower",
      origin: getTrustedOrigins(),
    }),
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 3,
      async sendVerificationOTP({ email, otp }, ctx) {
        try {
          await sendEmail({
            to: email,
            subject: "Your Dev Tower code",
            paragraphs: ["Enter this code to create your account or finish setting it up. It works for 5 minutes.", "If you didn't ask for it, ignore this email."],
            code: otp,
          });
        } catch {
          if (ctx?.request) unsentCodes.add(ctx.request);
        }
      },
    }),
    twoFactor({
      issuer: "Dev Tower",
      allowPasswordless: true,
    }),
    recoverWithCode,
  ],
});

/** How long a step-up keeps "add a Passkey" open for this session. */
const PASSKEY_GRANT_MS = 5 * 60_000;
export const passkeyGrantId = (sessionId: string) => `passkey-add:${sessionId}`;

/**
 * The first Passkey (onboarding) needs only the session. Any later one adds
 * access, so it needs a step-up from /api/security/passkeys first; finishing
 * the registration uses that grant up.
 */
async function requirePasskeyGrant(ctx: Parameters<Parameters<typeof createAuthMiddleware>[0]>[0], consume: boolean) {
  const session = await getSessionFromCtx(ctx);
  if (!session) return; // The endpoint itself answers 401.
  const passkeys = await prisma.passkey.count({ where: { userId: session.user.id } });
  if (passkeys === 0) return;
  const grant = await prisma.verification.findFirst({
    where: { identifier: passkeyGrantId(session.session.id), expiresAt: { gt: new Date() } },
  });
  if (!grant) {
    throw new APIError("FORBIDDEN", { message: "Verify it's you before adding a Passkey.", code: "STEP_UP_REQUIRED" });
  }
  if (consume) await prisma.verification.delete({ where: { id: grant.id } });
}

export function newPasskeyGrant(sessionId: string) {
  const now = new Date();
  return prisma.verification.create({
    data: {
      id: crypto.randomUUID(),
      identifier: passkeyGrantId(sessionId),
      value: "granted",
      expiresAt: new Date(now.getTime() + PASSKEY_GRANT_MS),
      createdAt: now,
      updatedAt: now,
    },
  });
}
