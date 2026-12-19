import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { emailOTP, twoFactor } from "better-auth/plugins";
import prisma from "./db";

export function getTrustedOrigins(): string[] {
  const candidates = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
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

export const auth = betterAuth({
  baseURL:
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : "http://localhost:3000"),
  secret: process.env.BETTER_AUTH_SECRET || "dev-tower-local-secret-change-in-production",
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
    customRules: {
      "/email-otp/send-verification-otp": { window: 60, max: 3 },
      "/sign-in/email-otp": { window: 60, max: 5 },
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
          console.info(`[dev-tower] Security email to ${user.email}: Passkey "${added.name || "Passkey"}" was added to your account (dev only)`);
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
      async sendVerificationOTP({ email, otp }) {
        if (process.env.NODE_ENV === "production") {
          // No email provider is wired up yet; never fall back to logging a code.
          throw new Error("Email delivery is not configured.");
        }
        console.info(`[dev-tower] Email code for ${email}: ${otp} (dev only; add an email provider before deploying)`);
      },
    }),
    twoFactor({
      issuer: "Dev Tower",
      allowPasswordless: true,
    }),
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
