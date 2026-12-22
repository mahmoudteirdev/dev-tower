import "server-only";

import { randomBytes, timingSafeEqual } from "node:crypto";
import { sha256Hex } from "@dev-tower/core";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { after } from "next/server";
import prisma from "./db";
import { securityEmail, securityEvent } from "./devices";
import { sendEmail } from "./email";

/** Wrong recovery codes allowed for one email before /recover locks. */
export const RECOVER_ATTEMPTS = 5;
const LOCK_MS = 15 * 60_000;
/** Recovery without codes waits this long after the email is confirmed. */
export const RECOVERY_WAIT_MS = 72 * 60 * 60_000;
/** The emailed link must be confirmed within a day, and a finished wait used within a week. */
const CONFIRM_MS = 24 * 60 * 60_000;
const FINISH_MS = 7 * 24 * 60 * 60_000;
/** One recovery email per account in this window, so the form can't flood an inbox. */
const RESEND_MS = 10 * 60_000;

const attemptsId = (email: string) => `recover-attempts:${email}`;
export const normalizeEmail = (email: unknown) => (typeof email === "string" ? email.trim().toLowerCase() : "");

/** Wrong tries so far for this email, and when the lock ends if it's locked. */
async function attempts(email: string) {
  const row = await prisma.verification.findFirst({ where: { identifier: attemptsId(email), expiresAt: { gt: new Date() } } });
  const used = row ? Number(row.value) || 0 : 0;
  return { used, lockedUntil: used >= RECOVER_ATTEMPTS ? row!.expiresAt : null };
}

async function recordFailure(email: string, userEmail: string | null) {
  const { used } = await attempts(email);
  const next = used + 1;
  // A fresh 15-minute window from the latest wrong code; reaching the limit locks for that window.
  await prisma.verification.deleteMany({ where: { identifier: attemptsId(email) } });
  await prisma.verification.create({
    data: { id: randomBytes(12).toString("hex"), identifier: attemptsId(email), value: String(next), expiresAt: new Date(Date.now() + LOCK_MS) },
  });
  if (next === RECOVER_ATTEMPTS && userEmail) {
    securityEmail(userEmail, "Account recovery is locked for 15 minutes", `${RECOVER_ATTEMPTS} wrong recovery codes were entered for your Dev Tower account. If this wasn't you, your account is still safe: nobody got in.`);
  }
  return RECOVER_ATTEMPTS - next;
}

function sameCode(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type CodeResult =
  | { ok: true; userId: string; codesLeft: number }
  | { ok: false; reason: "LOCKED"; retryAt: Date }
  | { ok: false; reason: "WRONG"; attemptsLeft: number };

/**
 * Checks one recovery code for an email and uses it up. The answer is the same
 * whether or not the email has an account, so /recover can't be used to find accounts.
 * `key` is Better Auth's secret, which encrypts the stored codes.
 */
export async function redeemRecoveryCode(emailInput: unknown, codeInput: unknown, key: Parameters<typeof symmetricDecrypt>[0]["key"]): Promise<CodeResult> {
  const email = normalizeEmail(emailInput);
  const code = typeof codeInput === "string" ? codeInput.trim() : "";
  const lock = await attempts(email);
  if (lock.lockedUntil) return { ok: false, reason: "LOCKED", retryAt: lock.lockedUntil };

  const user = email ? await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, twofactors: { select: { id: true, backupCodes: true } } } }) : null;
  const row = user?.twofactors[0];
  let codes: string[] = [];
  if (row) {
    try {
      const parsed = JSON.parse(await symmetricDecrypt({ key, data: row.backupCodes })) as unknown;
      if (Array.isArray(parsed)) codes = parsed.filter((c): c is string => typeof c === "string");
    } catch {
      codes = [];
    }
  }
  const match = code ? codes.find((c) => sameCode(c, code)) : undefined;
  if (!user || !row || !match) {
    const attemptsLeft = await recordFailure(email, user?.email ?? null);
    return attemptsLeft <= 0 ? { ok: false, reason: "LOCKED", retryAt: new Date(Date.now() + LOCK_MS) } : { ok: false, reason: "WRONG", attemptsLeft };
  }

  const left = codes.filter((c) => c !== match);
  // Use the code up only if it's still there, so two requests can't both spend it.
  const { count } = await prisma.twoFactor.updateMany({
    where: { id: row.id, backupCodes: row.backupCodes },
    data: { backupCodes: await symmetricEncrypt({ key, data: JSON.stringify(left) }) },
  });
  if (!count) return { ok: false, reason: "WRONG", attemptsLeft: RECOVER_ATTEMPTS - lock.used };
  await prisma.verification.deleteMany({ where: { identifier: attemptsId(email) } });
  return { ok: true, userId: user.id, codesLeft: left.length };
}

/**
 * After a recovery code: the lost Passkeys stop working and every session ends.
 * 2FA stays; the new session counts as verified, so the gate asks only for a new Passkey.
 */
export async function lockOutOldAccess(userId: string, email: string, codesLeft: number) {
  await prisma.$transaction([
    prisma.passkey.deleteMany({ where: { userId } }),
    prisma.session.deleteMany({ where: { userId } }),
  ]);
  await securityEvent(userId, null, "RECOVERY_CODE_USED", "account.recover");
  securityEmail(email, "A recovery code was used", `Someone got into your Dev Tower account with a recovery code. Your Passkeys were removed and every other session was signed out. ${codesLeft} recovery codes are left. If this wasn't you, use another recovery code now and replace your 2FA app.`);
}

/* ---------- Recovery without codes: confirm, wait 72 hours, set up again ---------- */

const token = () => randomBytes(24).toString("base64url");

/**
 * Starts a recovery for an email. Says nothing about whether the account exists:
 * the links go only to that inbox, and a failed send isn't reported.
 */
export async function startEmailRecovery(emailInput: unknown, origin: string) {
  const email = normalizeEmail(emailInput);
  const user = email ? await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } }) : null;
  if (!user) return;
  const recent = await prisma.accountRecovery.count({ where: { userId: user.id, cancelledAt: null, completedAt: null, createdAt: { gt: new Date(Date.now() - RESEND_MS) } } });
  if (recent) return;
  const confirm = token();
  const cancel = token();
  const { id } = await prisma.accountRecovery.create({ data: { userId: user.id, confirmTokenHash: sha256Hex(confirm), cancelTokenHash: sha256Hex(cancel) } });
  // After the response, so its timing doesn't tell whether the account exists.
  after(async () => {
    try {
      await sendEmail({
        to: user.email,
        subject: "Recover your Dev Tower account",
        paragraphs: [
          "Someone asked to get into your account without a Passkey or a recovery code.",
          "If it was you, start the 72-hour wait. Keep this email: you open the same link again when the wait is over. If it wasn't you, cancel it.",
        ],
        links: [
          { label: "Start the 72-hour wait", url: `${origin}/recover/email?t=${confirm}` },
          { label: "Cancel the recovery", url: `${origin}/recover/email/cancel?t=${cancel}` },
        ],
      });
    } catch {
      // Nobody has these links, so don't make the owner wait 10 minutes to ask again.
      await prisma.accountRecovery.delete({ where: { id } });
    }
  });
}

export type RecoveryView =
  | { state: "UNKNOWN" }
  | { state: "UNCONFIRMED" }
  | { state: "CANCELLED" }
  | { state: "WAITING"; readyAt: Date; confirmedAt: Date }
  | { state: "DONE" };

/**
 * The page behind the confirm link. Opening it changes nothing until the owner
 * presses Confirm (mail scanners open links too); once the wait is over it
 * finishes the recovery.
 */
export async function viewEmailRecovery(t: unknown): Promise<RecoveryView> {
  if (typeof t !== "string" || !t) return { state: "UNKNOWN" };
  const r = await prisma.accountRecovery.findUnique({ where: { confirmTokenHash: sha256Hex(t) }, include: { user: { select: { email: true } } } });
  if (!r) return { state: "UNKNOWN" };
  if (r.cancelledAt) return { state: "CANCELLED" };
  if (r.completedAt) return { state: "DONE" };
  const now = new Date();
  if (!r.confirmedAt || !r.readyAt) return now.getTime() - r.createdAt.getTime() > CONFIRM_MS ? { state: "UNKNOWN" } : { state: "UNCONFIRMED" };
  if (now.getTime() - r.readyAt.getTime() > FINISH_MS) return { state: "UNKNOWN" };
  if (r.readyAt > now) return { state: "WAITING", readyAt: r.readyAt, confirmedAt: r.confirmedAt };

  // The wait is over: claim it first so two visits don't both run it.
  const { count } = await prisma.accountRecovery.updateMany({ where: { id: r.id, completedAt: null, cancelledAt: null }, data: { completedAt: now } });
  if (count) {
    await prisma.$transaction([
      prisma.passkey.deleteMany({ where: { userId: r.userId } }),
      prisma.twoFactor.deleteMany({ where: { userId: r.userId } }),
      prisma.user.update({ where: { id: r.userId }, data: { twoFactorEnabled: false, recoveryCodesSavedAt: null } }),
      prisma.session.deleteMany({ where: { userId: r.userId } }),
      prisma.deviceToken.updateMany({ where: { userId: r.userId, revokedAt: null }, data: { revokedAt: now } }),
    ]);
    await securityEvent(r.userId, null, "RECOVERY_COMPLETED", "account.recover.email");
    // Any other open request must not wipe the new setup 72 hours from now.
    await cancelPendingRecoveries(r.userId);
    securityEmail(r.user.email, "Your account was recovered", "The 72-hour wait is over. Every Passkey, 2FA app, session and token was removed. Sign in with an email code to set up security again.");
  }
  return { state: "DONE" };
}

/** The Confirm button behind the emailed link: starts the 72 hours. Returns whose account it is. */
export async function confirmEmailRecovery(t: string) {
  const r = await prisma.accountRecovery.findUnique({ where: { confirmTokenHash: sha256Hex(t) }, include: { user: { select: { email: true } } } });
  if (!r) return null;
  const now = new Date();
  const { count } = await prisma.accountRecovery.updateMany({
    where: { id: r.id, confirmedAt: null, cancelledAt: null, completedAt: null, createdAt: { gt: new Date(now.getTime() - CONFIRM_MS) } },
    data: { confirmedAt: now, readyAt: new Date(now.getTime() + RECOVERY_WAIT_MS) },
  });
  if (!count) return null;
  await securityEvent(r.userId, null, "RECOVERY_STARTED", "account.recover.email");
  securityEmail(r.user.email, "The 72-hour recovery has started", "In 72 hours, whoever has the link from the first email can set up your Dev Tower account again. If this wasn't you, sign in normally or use the cancel link from the first email.");
  return r.userId;
}

/** A running 72-hour recovery, shown to the owner in every signed-in session: the email alone may be in the wrong hands. */
export async function pendingRecovery(userId: string) {
  return prisma.accountRecovery.findFirst({
    where: { userId, cancelledAt: null, completedAt: null, readyAt: { gt: new Date(Date.now() - FINISH_MS) } },
    orderBy: { readyAt: "asc" },
    select: { readyAt: true },
  });
}

/** Got in with a recovery code in the last day and still has the old 2FA app: the phone may be lost too. */
export async function shouldReplaceTotp(userId: string) {
  const last = await prisma.securityEvent.findFirst({
    where: { userId, kind: { in: ["RECOVERY_CODE_USED", "TOTP_REPLACED"] }, createdAt: { gt: new Date(Date.now() - 24 * 60 * 60_000) } },
    orderBy: { createdAt: "desc" },
    select: { kind: true },
  });
  return last?.kind === "RECOVERY_CODE_USED";
}

/** The cancel link: stops every recovery of that account that hasn't finished. */
export async function cancelEmailRecovery(t: unknown) {
  if (typeof t !== "string" || !t) return false;
  const r = await prisma.accountRecovery.findUnique({ where: { cancelTokenHash: sha256Hex(t) }, include: { user: { select: { email: true } } } });
  if (!r || r.completedAt) return false;
  if (await cancelPendingRecoveries(r.userId)) {
    securityEmail(r.user.email, "Account recovery was cancelled", "Nothing changed on your Dev Tower account.");
  }
  return true;
}

/** Stops any pending recovery: a full sign-in (Passkey and 2FA), a recovery code, or the owner's Cancel. */
export async function cancelPendingRecoveries(userId: string) {
  const { count } = await prisma.accountRecovery.updateMany({
    where: { userId, completedAt: null, cancelledAt: null },
    data: { cancelledAt: new Date() },
  });
  if (count) await securityEvent(userId, null, "RECOVERY_CANCELLED", "account.recover.email");
  return count > 0;
}
