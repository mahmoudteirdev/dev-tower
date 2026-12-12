import { describe, expect, it } from "vitest";
import { evaluateSecurityGate } from "../src/security/gate.js";

describe("Mandatory Passkey + 2FA Security Gate", () => {
  it("blocks account with neither passkey nor 2FA", () => {
    const res = evaluateSecurityGate({
      passkeyCount: 0,
      twoFactorEnabled: false,
      mfaVerifiedAt: null,
      recoveryCodesSaved: true,
    });
    expect(res.allowed).toBe(false);
    expect(res.code).toBe("SECURITY_ENROLLMENT_REQUIRED");
    expect(res.missing).toEqual(["PASSKEY", "TWO_FACTOR"]);
    expect(res.redirectTo).toBe("/onboarding/security");
  });

  it("blocks account with passkey only (missing 2FA)", () => {
    const res = evaluateSecurityGate({
      passkeyCount: 1,
      twoFactorEnabled: false,
      mfaVerifiedAt: new Date(),
      recoveryCodesSaved: true,
    });
    expect(res.allowed).toBe(false);
    expect(res.code).toBe("SECURITY_ENROLLMENT_REQUIRED");
    expect(res.missing).toEqual(["TWO_FACTOR"]);
  });

  it("blocks account with 2FA only (missing passkey)", () => {
    const res = evaluateSecurityGate({
      passkeyCount: 0,
      twoFactorEnabled: true,
      mfaVerifiedAt: new Date(),
      recoveryCodesSaved: true,
    });
    expect(res.allowed).toBe(false);
    expect(res.code).toBe("SECURITY_ENROLLMENT_REQUIRED");
    expect(res.missing).toEqual(["PASSKEY"]);
  });

  it("requires step-up verification when session lacks mfaVerifiedAt", () => {
    const res = evaluateSecurityGate({
      passkeyCount: 1,
      twoFactorEnabled: true,
      mfaVerifiedAt: null,
      recoveryCodesSaved: true,
    });
    expect(res.allowed).toBe(false);
    expect(res.code).toBe("STEP_UP_REQUIRED");
    expect(res.redirectTo).toBe("/sign-in");
  });

  it("expires step-up verification after maxStepUpAgeMinutes", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    const oldMfa = new Date("2026-12-08T11:30:00Z");
    const res = evaluateSecurityGate({
      passkeyCount: 2,
      twoFactorEnabled: true,
      mfaVerifiedAt: oldMfa,
      recoveryCodesSaved: true,
      maxStepUpAgeMinutes: 15,
      now,
    });
    expect(res.allowed).toBe(false);
    expect(res.code).toBe("STEP_UP_REQUIRED");
  });

  it("allows full access when passkey, 2FA, and active AAL2 verification are present", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    const recentMfa = new Date("2026-12-08T11:55:00Z");
    const res = evaluateSecurityGate({
      passkeyCount: 1,
      twoFactorEnabled: true,
      mfaVerifiedAt: recentMfa,
      recoveryCodesSaved: true,
      maxStepUpAgeMinutes: 15,
      now,
    });
    expect(res.allowed).toBe(true);
    expect(res.code).toBe("ALLOWED");
    expect(res.missing).toEqual([]);
  });

  it("sends a verified user back to the gate until recovery codes are saved", () => {
    const res = evaluateSecurityGate({
      passkeyCount: 1,
      twoFactorEnabled: true,
      mfaVerifiedAt: new Date(),
      recoveryCodesSaved: false,
    });
    expect(res.allowed).toBe(false);
    expect(res.code).toBe("SECURITY_ENROLLMENT_REQUIRED");
    expect(res.missing).toEqual(["RECOVERY_CODES"]);
    expect(res.redirectTo).toBe("/onboarding/security");
  });

  it("asks for TOTP before recovery codes when the session is not verified", () => {
    const res = evaluateSecurityGate({
      passkeyCount: 1,
      twoFactorEnabled: true,
      mfaVerifiedAt: null,
      recoveryCodesSaved: false,
    });
    expect(res.code).toBe("STEP_UP_REQUIRED");
    expect(res.redirectTo).toBe("/sign-in");
  });
});
