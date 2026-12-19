import "server-only";

import { sha256Hex } from "@dev-tower/core";
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
} from "@simplewebauthn/server";
import { createOTP } from "@better-auth/utils/otp";
import { APIError } from "better-auth/api";
import { symmetricDecrypt } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { auth, getTrustedOrigins, passkeyRpID } from "./auth";
import prisma from "./db";
import { requireEnforcedSecurity, SecurityGateError } from "./security-gate";

const MAX_TRIES = 3;
const LOCK_MS = 60_000;
const CHALLENGE_MS = 5 * 60_000;
/** A TOTP code stays valid for about a minute either side; refuse it again for longer than that. */
const REPLAY_MS = 5 * 60_000;

/** Who is verifying, and for what (audit `action`). */
interface Ctx {
  userId: string;
  /** Null for a paired phone, which has a device token instead of a session. */
  sessionId: string | null;
  action: string;
  headers: Headers;
}

const ProofSchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal("totp"), code: z.string() }),
  z.object({
    method: z.literal("passkey"),
    challengeId: z.string(),
    response: z.custom<AuthenticationResponseJSON>((v) => typeof v === "object" && v !== null),
  }),
]);
export type StepUpProof = z.infer<typeof ProofSchema>;

function fail(message: string, status: number, details: Record<string, unknown> = {}) {
  return new SecurityGateError(message, status, "STEP_UP_FAILED", details);
}

function audit(ctx: Ctx, kind: "STEP_UP_OK" | "STEP_UP_FAILED" | "STEP_UP_LOCKED", method: string, codeHash?: string) {
  return prisma.securityEvent.create({
    data: { userId: ctx.userId, sessionId: ctx.sessionId, action: ctx.action, kind, method, codeHash },
  });
}

/** The account's lockout row (on its TOTP record); throws while locked. */
async function lockoutRow(ctx: Ctx) {
  const row = await prisma.twoFactor.findFirst({
    where: { userId: ctx.userId },
    select: { id: true, lockedUntil: true },
  });
  if (!row) throw fail("Set up your authenticator first.", 409);
  if (row.lockedUntil && row.lockedUntil > new Date()) {
    throw fail("Too many tries. Try again in 60 s.", 429, { lockedUntil: row.lockedUntil.toISOString() });
  }
  return row;
}

/** Counts a failed proof; the third in a row locks step-up and TOTP sign-in for 60s. */
async function recordFailure(ctx: Ctx, rowId: string, method: string, what: string): Promise<never> {
  const { failedVerificationCount } = await prisma.twoFactor.update({
    where: { id: rowId },
    data: { failedVerificationCount: { increment: 1 } },
    select: { failedVerificationCount: true },
  });
  const failed = failedVerificationCount ?? MAX_TRIES;
  if (failed >= MAX_TRIES) {
    const lockedUntil = new Date(Date.now() + LOCK_MS);
    await prisma.twoFactor.update({ where: { id: rowId }, data: { failedVerificationCount: 0, lockedUntil } });
    await audit(ctx, "STEP_UP_LOCKED", method);
    throw fail("Too many tries. Try again in 60 s.", 429, { lockedUntil: lockedUntil.toISOString() });
  }
  await audit(ctx, "STEP_UP_FAILED", method);
  const left = MAX_TRIES - failed;
  throw fail(`${what} ${left} ${left === 1 ? "try" : "tries"} left.`, 400, { attemptsLeft: left });
}

function clearFailures(rowId: string) {
  return prisma.twoFactor.update({
    where: { id: rowId },
    data: { failedVerificationCount: 0, lockedUntil: null },
  });
}

/**
 * Checks a 6-digit TOTP code under the shared 3-tries/60s lock, and refuses a
 * code that was already used. Returns Better Auth's response headers: the
 * first code (turning 2FA on) replaces the session cookie. `check` replaces
 * Better Auth's session-bound check (a phone has no session).
 */
export async function verifyTotpCode(ctx: Ctx, code: unknown, check?: (code: string) => Promise<boolean>): Promise<Headers> {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) throw fail("Enter the 6-digit code.", 400);
  const row = await lockoutRow(ctx);

  const codeHash = sha256Hex(`${ctx.userId}:${code}`);
  const used = await prisma.securityEvent.count({
    where: { userId: ctx.userId, codeHash, createdAt: { gt: new Date(Date.now() - REPLAY_MS) } },
  });
  if (used) throw fail("That code was already used. Wait for the next one.", 400);

  let headers = new Headers();
  if (check) {
    if (!(await check(code))) return recordFailure(ctx, row.id, "totp", "Code didn't match.");
  } else {
    try {
      ({ headers } = await auth.api.verifyTOTP({ body: { code }, headers: ctx.headers, returnHeaders: true }));
    } catch (err) {
      if (err instanceof APIError && err.statusCode === 401) {
        return recordFailure(ctx, row.id, "totp", "Code didn't match.");
      }
      throw err;
    }
  }
  await clearFailures(row.id);
  await audit(ctx, "STEP_UP_OK", "totp", codeHash);
  return headers;
}

/**
 * A paired phone's 2FA code (pairing, and the vault later): the same lock and
 * replay rules as the web, checked against the stored secret.
 */
export async function verifyDeviceTotp(userId: string, action: string, code: unknown) {
  await verifyTotpCode({ userId, sessionId: null, action, headers: new Headers() }, code, async (c) => {
    const row = await prisma.twoFactor.findFirst({ where: { userId }, select: { secret: true } });
    if (!row) return false;
    const secret = await symmetricDecrypt({ key: (await auth.$context).secretConfig, data: row.secret });
    return createOTP(secret).verify(c);
  });
}

/** Starts a Passkey step-up: a single-use challenge tied to this session. */
export async function createPasskeyChallenge(headers: Headers) {
  const { user, session } = await requireEnforcedSecurity(headers);
  const passkeys = await prisma.passkey.findMany({
    where: { userId: user.id },
    select: { credentialID: true, transports: true },
  });
  const options = await generateAuthenticationOptions({
    rpID: passkeyRpID,
    userVerification: "required",
    allowCredentials: passkeys.map((p) => ({
      id: p.credentialID,
      transports: p.transports?.split(",") as AuthenticatorTransportFuture[] | undefined,
    })),
  });
  const now = new Date();
  const challenge = await prisma.verification.create({
    data: {
      id: randomUUID(),
      identifier: `step-up:${session.id}`,
      value: options.challenge,
      expiresAt: new Date(now.getTime() + CHALLENGE_MS),
      createdAt: now,
      updatedAt: now,
    },
  });
  return { challengeId: challenge.id, options };
}

async function verifyPasskeyProof(ctx: Ctx, challengeId: string, response: AuthenticationResponseJSON) {
  const row = await lockoutRow(ctx);
  const challenge = await prisma.verification.findFirst({
    where: { id: challengeId, identifier: `step-up:${ctx.sessionId}` },
  });
  if (!challenge || challenge.expiresAt < new Date()) throw fail("That Passkey check expired. Try again.", 400);
  await prisma.verification.delete({ where: { id: challenge.id } }); // single use

  const passkey = await prisma.passkey.findFirst({
    where: { userId: ctx.userId, credentialID: response.id },
  });
  if (!passkey) return recordFailure(ctx, row.id, "passkey", "That Passkey isn't on this account.");

  let newCounter: number;
  try {
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.value,
      expectedOrigin: getTrustedOrigins(),
      expectedRPID: passkeyRpID,
      credential: {
        id: passkey.credentialID,
        publicKey: Buffer.from(passkey.publicKey, "base64"),
        counter: passkey.counter,
        transports: passkey.transports?.split(",") as AuthenticatorTransportFuture[] | undefined,
      },
      requireUserVerification: true,
    });
    if (!result.verified) throw new Error("not verified");
    newCounter = result.authenticationInfo.newCounter;
  } catch {
    return recordFailure(ctx, row.id, "passkey", "Passkey check failed.");
  }
  await prisma.passkey.update({ where: { id: passkey.id }, data: { counter: newCounter, lastUsedAt: new Date() } });
  await clearFailures(row.id);
  await audit(ctx, "STEP_UP_OK", "passkey");
}

/**
 * The step-up guard for one sensitive action: AAL2 session plus a fresh proof
 * (Passkey or 6-digit code) sent with this very request. One proof authorises
 * one action: Passkey challenges are single-use and TOTP codes can't repeat.
 */
export async function requireStepUp(headers: Headers, action: string, proof: unknown) {
  const access = await requireEnforcedSecurity(headers);
  const parsed = ProofSchema.safeParse(proof);
  if (!parsed.success) throw fail("Verify it's you first.", 401);

  const ctx = { userId: access.user.id, sessionId: access.session.id, action, headers };
  if (parsed.data.method === "totp") await verifyTotpCode(ctx, parsed.data.code);
  else await verifyPasskeyProof(ctx, parsed.data.challengeId, parsed.data.response);
  return { ...access, method: parsed.data.method };
}
