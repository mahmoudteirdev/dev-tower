import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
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
