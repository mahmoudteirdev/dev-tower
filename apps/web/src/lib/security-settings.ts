import "server-only";

import { createOTP } from "@better-auth/utils/otp";
import { evaluateSecurityGate, sha256Hex } from "@dev-tower/core";
import { generateRandomString, symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import { auth } from "./auth";
import { normalizeUserCode, newUserCode } from "./cli";
import prisma from "./db";
import { MOBILE_SCOPES, MOBILE_TOKEN_DAYS, newMobileToken, PAIR_SECONDS, securityEmail, securityEvent } from "./devices";
import { SecurityGateError } from "./security-gate";
import { verifyDeviceTotp } from "./step-up";

const ISSUER = "Dev Tower";
/** A started 2FA replacement waits this long for the first code from the new app. */
const REPLACE_MS = 10 * 60_000;
const replaceId = (sessionId: string) => `totp-replace:${sessionId}`;

/** Better Auth's own key, so secrets we write read back through its 2FA checks. */
async function authKey() {
  return (await auth.$context).secretConfig;
}

/** How many of the 10 recovery codes are still unused. */
export async function recoveryCodesLeft(userId: string) {
  const row = await prisma.twoFactor.findFirst({ where: { userId }, select: { backupCodes: true } });
  if (!row) return 0;
  try {
    const codes = JSON.parse(await symmetricDecrypt({ key: await authKey(), data: row.backupCodes })) as unknown;
    return Array.isArray(codes) ? codes.length : 0;
  } catch {
    return 0;
  }
}

/**
 * Step 1 of replacing the authenticator (after step-up): a new secret, held
 * encrypted for 10 minutes. The old app keeps working until step 2.
 */
export async function startTotpReplace(sessionId: string, email: string) {
  const secret = generateRandomString(32);
  const now = new Date();
  await prisma.verification.deleteMany({ where: { identifier: replaceId(sessionId) } });
  await prisma.verification.create({
    data: {
      id: randomUUID(),
      identifier: replaceId(sessionId),
      value: await symmetricEncrypt({ key: await authKey(), data: secret }),
      expiresAt: new Date(now.getTime() + REPLACE_MS),
      createdAt: now,
      updatedAt: now,
    },
  });
  return { totpURI: createOTP(secret).url(ISSUER, email) };
}

/** Step 2: a code from the new app proves it's set up; then it replaces the old one. */
export async function confirmTotpReplace(user: { id: string; email: string }, sessionId: string, code: unknown) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) throw new SecurityGateError("Enter the 6-digit code.", 400, "BAD_CODE");
  const pending = await prisma.verification.findFirst({
    where: { identifier: replaceId(sessionId), expiresAt: { gt: new Date() } },
  });
  if (!pending) throw new SecurityGateError("That setup expired. Start again.", 410, "REPLACE_EXPIRED");
  const key = await authKey();
  const secret = await symmetricDecrypt({ key, data: pending.value });
  if (!(await createOTP(secret).verify(code))) {
    throw new SecurityGateError("Code didn't match. Check the new app and try the next code.", 400, "BAD_CODE");
  }
  await prisma.$transaction([
    prisma.twoFactor.updateMany({
      where: { userId: user.id },
      data: { secret: await symmetricEncrypt({ key, data: secret }), verified: true, failedVerificationCount: 0, lockedUntil: null },
    }),
    prisma.verification.delete({ where: { id: pending.id } }),
  ]);
  await securityEvent(user.id, sessionId, "TOTP_REPLACED", "totp.replace");
  securityEmail(user.email, "Your 2FA app was replaced", "A new authenticator app was set up for your Dev Tower account. Codes from the old one stopped working. If that wasn't you, sign in and check Settings › Security.");
}

// ---------------------------------------------------------------- pairing

/** A new pairing code for the QR (after step-up). Older unused codes stop working. */
export async function newPairCode(userId: string) {
  await prisma.pairCode.deleteMany({ where: { userId, claimedAt: null } });
  const code = newUserCode();
  const row = await prisma.pairCode.create({
    data: { userId, codeHash: sha256Hex(code), expiresAt: new Date(Date.now() + PAIR_SECONDS * 1000) },
  });
  return { id: row.id, code, expiresAt: row.expiresAt };
}

async function gateMet(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { twoFactorEnabled: true, recoveryCodesSavedAt: true, _count: { select: { passkeys: true } } },
  });
  if (!user) return false;
  return evaluateSecurityGate({
    passkeyCount: user._count.passkeys,
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    mfaVerifiedAt: new Date(),
    recoveryCodesSaved: Boolean(user.recoveryCodesSavedAt),
  }).allowed;
}

const BLOCKED = "Pairing blocked. Finish Passkey + 2FA on the web first.";

function findCode(input: unknown) {
  const code = typeof input === "string" ? normalizeUserCode(input) : null;
  if (!code) throw new SecurityGateError("Enter the 8-letter code from the web.", 400, "BAD_CODE");
  return prisma.pairCode.findUnique({
    where: { codeHash: sha256Hex(code) },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
}

/** What the phone shows before Face ID: whose account it is about to join. */
export async function previewPairCode(input: unknown) {
  const row = await findCode(input);
  if (!row || row.claimedAt) throw new SecurityGateError("That code isn't valid. Scan the code on the web again.", 404, "PAIR_INVALID");
  if (row.expiresAt < new Date()) throw new SecurityGateError("That code expired. Press New code on the web.", 410, "PAIR_EXPIRED");
  if (!(await gateMet(row.userId))) throw new SecurityGateError(BLOCKED, 403, "PAIR_BLOCKED");
  return { email: row.user.email, name: row.user.name, expiresIn: Math.ceil((row.expiresAt.getTime() - Date.now()) / 1000) };
}

/**
 * The phone claims the code with its device key and the account's 2FA code
 * (so a photo of the QR alone can't pair). The code works once, and the phone
 * gets a MOBILE token (shown once) that Settings › Security can revoke.
 */
export async function claimPairCode(input: unknown, device: string, publicKey: string, totp: string) {
  const row = await findCode(input);
  if (!row) throw new SecurityGateError("That code isn't valid. Scan the code on the web again.", 404, "PAIR_INVALID");
  if (row.claimedAt) throw new SecurityGateError("That code was already used. Press New code on the web.", 410, "PAIR_USED");
  if (row.expiresAt < new Date()) throw new SecurityGateError("That code expired. Press New code on the web.", 410, "PAIR_EXPIRED");
  if (!(await gateMet(row.userId))) throw new SecurityGateError(BLOCKED, 403, "PAIR_BLOCKED");
  await verifyDeviceTotp(row.userId, "device.pair", totp);
  const claimed = await prisma.pairCode.updateMany({
    where: { id: row.id, claimedAt: null, expiresAt: { gt: new Date() } },
    data: { claimedAt: new Date(), device },
  });
  if (claimed.count !== 1) {
    throw row.claimedAt
      ? new SecurityGateError("That code was already used. Press New code on the web.", 410, "PAIR_USED")
      : new SecurityGateError("That code expired. Press New code on the web.", 410, "PAIR_EXPIRED");
  }
  if (!(await gateMet(row.userId))) throw new SecurityGateError(BLOCKED, 403, "PAIR_BLOCKED");

  const minted = newMobileToken();
  const expiresAt = new Date(Date.now() + MOBILE_TOKEN_DAYS * 86_400_000);
  const token = await prisma.deviceToken.create({
    data: { userId: row.userId, kind: "MOBILE", label: device, tokenHash: minted.hash, scopes: MOBILE_SCOPES, publicKey, expiresAt },
  });
  await prisma.pairCode.update({ where: { id: row.id }, data: { tokenId: token.id } });
  await securityEvent(row.userId, null, "DEVICE_PAIRED", "device.pair");
  securityEmail(row.user.email, "A phone was paired", `${device} was paired with your Dev Tower account. If that wasn't you, sign in and revoke it in Settings › Security.`);
  return { token: minted.token, expiresAt, user: { name: row.user.name, email: row.user.email } };
}
