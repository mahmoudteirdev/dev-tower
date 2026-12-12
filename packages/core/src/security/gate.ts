export type SecurityGateCode =
  | "ALLOWED"
  | "SECURITY_ENROLLMENT_REQUIRED"
  | "STEP_UP_REQUIRED";

export type MissingSecurityRequirement =
  | "PASSKEY"
  | "TWO_FACTOR"
  | "MFA_VERIFICATION"
  | "RECOVERY_CODES";

export interface SecurityGateInput {
  passkeyCount: number;
  twoFactorEnabled: boolean;
  mfaVerifiedAt: Date | string | null | undefined;
  /** The user confirmed they saved their recovery codes (last step of enrollment). */
  recoveryCodesSaved: boolean;
  /** Optional max age in minutes for high-risk step-up actions (reveal secret, restore DB, mint MCP token). */
  maxStepUpAgeMinutes?: number;
  now?: Date;
}

export interface SecurityGateResult {
  allowed: boolean;
  code: SecurityGateCode;
  hasPasskey: boolean;
  has2FA: boolean;
  isMfaVerified: boolean;
  missing: MissingSecurityRequirement[];
  redirectTo?: "/onboarding/security" | "/sign-in";
}

/**
 * Evaluates the zero-bypass mandatory security policy:
 * Every account MUST have >= 1 Passkey AND 2FA enabled AND an active MFA-verified session,
 * and must have saved its recovery codes. Order matches the gate: Passkey → TOTP → codes;
 * an enrolled user who has not verified TOTP in this session goes back to sign-in first.
 */
export function evaluateSecurityGate(input: SecurityGateInput): SecurityGateResult {
  const hasPasskey = input.passkeyCount >= 1;
  const has2FA = Boolean(input.twoFactorEnabled);
  const missing: MissingSecurityRequirement[] = [];

  if (!hasPasskey) missing.push("PASSKEY");
  if (!has2FA) missing.push("TWO_FACTOR");

  if (missing.length > 0) {
    return {
      allowed: false,
      code: "SECURITY_ENROLLMENT_REQUIRED",
      hasPasskey,
      has2FA,
      isMfaVerified: false,
      missing,
      redirectTo: "/onboarding/security",
    };
  }

  const verifiedDate = input.mfaVerifiedAt ? new Date(input.mfaVerifiedAt) : null;
  const now = input.now ?? new Date();
  let isMfaVerified = Boolean(verifiedDate && !Number.isNaN(verifiedDate.getTime()));

  if (isMfaVerified && verifiedDate && input.maxStepUpAgeMinutes !== undefined) {
    const ageMs = now.getTime() - verifiedDate.getTime();
    if (ageMs > input.maxStepUpAgeMinutes * 60 * 1000 || ageMs < 0) {
      isMfaVerified = false;
    }
  }

  if (!isMfaVerified) {
    return {
      allowed: false,
      code: "STEP_UP_REQUIRED",
      hasPasskey,
      has2FA,
      isMfaVerified: false,
      missing: ["MFA_VERIFICATION"],
      redirectTo: "/sign-in",
    };
  }

  if (!input.recoveryCodesSaved) {
    return {
      allowed: false,
      code: "SECURITY_ENROLLMENT_REQUIRED",
      hasPasskey,
      has2FA,
      isMfaVerified: true,
      missing: ["RECOVERY_CODES"],
      redirectTo: "/onboarding/security",
    };
  }

  return {
    allowed: true,
    code: "ALLOWED",
    hasPasskey,
    has2FA,
    isMfaVerified: true,
    missing: [],
  };
}
