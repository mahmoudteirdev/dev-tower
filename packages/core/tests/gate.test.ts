import { describe, expect, it } from "vitest";
import { evaluateSecurityGate } from "../src/security/gate.js";

describe("Mandatory Passkey + 2FA Security Gate", () => {
  it("blocks account with neither passkey nor 2FA", () => {
    const res = evaluateSecurityGate({
      passkeyCount: 0,
      twoFactorEnabled: false,
      mfaVerifiedAt: null,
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
    });
    expect(res.allowed).toBe(false);
    expect(res.code).toBe("STEP_UP_REQUIRED");
    expect(res.redirectTo).toBe("/verify-mfa");
  });

  it("expires step-up verification after maxStepUpAgeMinutes", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    const oldMfa = new Date("2026-12-08T11:30:00Z");
    const res = evaluateSecurityGate({
      passkeyCount: 2,
      twoFactorEnabled: true,
      mfaVerifiedAt: oldMfa,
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
      maxStepUpAgeMinutes: 15,
      now,
    });
    expect(res.allowed).toBe(true);
    expect(res.code).toBe("ALLOWED");
    expect(res.missing).toEqual([]);
  });
});
