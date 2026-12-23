import {
  evaluateSecurityGate,
  sha256Hex,
  type SecurityGateResult,
} from "@dev-tower/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "./auth";
import prisma from "./db";

export class SecurityGateError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Partial<SecurityGateResult> | Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code: string,
    details: Partial<SecurityGateResult> | Record<string, unknown> = {},
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface EnforcedSecurityOptions {
  maxStepUpAgeMinutes?: number;
}

/**
 * Reads what the gate needs for one user and session from the database and
 * evaluates it. Shared by API routes (requireEnforcedSecurity) and pages (lib/access).
 */
export async function loadSecurityState(
  userId: string,
  sessionId: string,
  options: EnforcedSecurityOptions = {},
) {
  const [user, passkeyCount, dbSession] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, twoFactorEnabled: true, recoveryCodesSavedAt: true },
    }),
    prisma.passkey.count({ where: { userId } }),
    prisma.session.findUnique({ where: { id: sessionId }, select: { mfaVerifiedAt: true } }),
  ]);
  if (!user) return null;

  const gate = evaluateSecurityGate({
    passkeyCount,
    twoFactorEnabled: Boolean(user.twoFactorEnabled),
    mfaVerifiedAt: dbSession?.mfaVerifiedAt ?? null,
    recoveryCodesSaved: Boolean(user.recoveryCodesSavedAt),
    maxStepUpAgeMinutes: options.maxStepUpAgeMinutes,
  });
  return { user, gate };
}

/**
 * Zero-bypass mandatory security guard for all protected Web APIs and Server Actions.
 * Blocks any user without BOTH an enrolled Passkey AND active 2FA TOTP + verified AAL2 session.
 */
export async function requireEnforcedSecurity(
  headers: Headers,
  options: EnforcedSecurityOptions = {},
) {
  const sessionResult = await auth.api.getSession({ headers });
  if (!sessionResult?.user || !sessionResult?.session) {
    throw new SecurityGateError("Authentication required.", 401, "UNAUTHORIZED");
  }

  const state = await loadSecurityState(sessionResult.user.id, sessionResult.session.id, options);
  if (!state) {
    throw new SecurityGateError("User not found.", 401, "UNAUTHORIZED");
  }
  const { user: userRecord, gate } = state;

  if (!gate.allowed) {
    throw new SecurityGateError(
      gate.code === "SECURITY_ENROLLMENT_REQUIRED"
        ? "Mandatory Passkey and 2FA setup must be completed before accessing Dev Tower."
        : "Passkey or 2FA verification is required for this session.",
      403,
      gate.code,
      gate,
    );
  }

  return {
    user: userRecord,
    session: sessionResult.session,
    gate,
  };
}

/**
 * Validates Mobile, CLI, and MCP bearer tokens and ensures the owning user STILL enforces Passkey + 2FA.
 */
export async function verifyDeviceBearerToken(
  authHeader: string | null,
  expectedKind?: "MOBILE" | "CLI" | "MCP",
) {
  if (!authHeader?.startsWith("Bearer ")) {
    throw new SecurityGateError("Missing Bearer device token.", 401, "UNAUTHORIZED");
  }
  const rawToken = authHeader.slice("Bearer ".length).trim();
  const tokenHash = sha256Hex(rawToken);

  const token = await prisma.deviceToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          name: true,
          twoFactorEnabled: true,
          recoveryCodesSavedAt: true,
          _count: { select: { passkeys: true } },
        },
      },
    },
  });

  if (!token || token.revokedAt || (token.expiresAt && token.expiresAt < new Date())) {
    throw new SecurityGateError("Invalid or expired device token.", 401, "TOKEN_INVALID");
  }

  if (expectedKind && token.kind !== expectedKind) {
    throw new SecurityGateError(`Token kind ${token.kind} cannot access ${expectedKind} endpoints.`, 403, "FORBIDDEN_TOKEN_KIND");
  }

  const gate = evaluateSecurityGate({
    passkeyCount: token.user._count.passkeys,
    twoFactorEnabled: Boolean(token.user.twoFactorEnabled),
    mfaVerifiedAt: token.createdAt, // Token could only be minted under an AAL2 session
    recoveryCodesSaved: Boolean(token.user.recoveryCodesSavedAt),
  });

  if (!gate.allowed) {
    throw new SecurityGateError(
      "Owning account no longer meets mandatory Passkey + 2FA policy.",
      403,
      gate.code,
      gate,
    );
  }

  await prisma.deviceToken.update({
    where: { id: token.id },
    data: { lastUsedAt: new Date() },
  });

  return token;
}

export function securityErrorResponse(err: unknown) {
  if (err instanceof SecurityGateError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
        ...err.details,
      },
      { status: err.status },
    );
  }
  // The body was missing a field or wasn't JSON: the caller's mistake, not the server's.
  if (err instanceof z.ZodError) {
    const issue = err.issues[0];
    return NextResponse.json({ error: `${issue?.path.join(".") || "Request"}: ${issue?.message}`, code: "BAD_REQUEST" }, { status: 400 });
  }
  if (err instanceof SyntaxError) {
    console.error("[SecurityGate] Unreadable JSON:", err);
    return NextResponse.json({ error: "The request isn't valid JSON.", code: "BAD_REQUEST" }, { status: 400 });
  }
  console.error("[SecurityGate] Unexpected error:", err);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}
