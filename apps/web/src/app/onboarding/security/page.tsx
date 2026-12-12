"use client";

import { CheckCircle2, Fingerprint, KeyRound, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

interface SecurityStatus {
  authenticated: boolean;
  hasPasskey: boolean;
  has2FA: boolean;
  isMfaVerified: boolean;
  code: string;
}

export default function MandatorySecurityOnboardingPage() {
  const router = useRouter();
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [passkeyName, setPasskeyName] = useState("Primary Workstation Passkey");
  const [password, setPassword] = useState("");
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshStatus = useCallback(async () => {
    const res = await fetch("/api/security/status");
    const data = (await res.json()) as SecurityStatus;
    setStatus(data);
  }, []);

  useEffect(() => {
    // setStatus runs after the fetch resolves, not synchronously; the rule can't see through the callback.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshStatus();
  }, [refreshStatus]);

  async function handleEnrollPasskey() {
    setError(null);
    setBusy(true);
    try {
      const res = await authClient.passkey.addPasskey({
        name: passkeyName || "Primary Passkey",
      });
      if (res?.error) throw new Error(res.error.message || "Failed to register passkey");
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Passkey registration failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleStart2FA() {
    setError(null);
    setBusy(true);
    try {
      const res = await authClient.twoFactor.enable({ password });
      if (res.error) throw new Error(res.error.message || "Failed to enable 2FA");
      const data = res.data as { totpURI?: string; backupCodes?: string[] } | null;
      setTotpUri(data?.totpURI ?? null);
      setBackupCodes(data?.backupCodes ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not initialize 2FA");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm2FA() {
    setError(null);
    setBusy(true);
    try {
      const res = await authClient.twoFactor.verifyTotp({ code: totpCode.trim() });
      if (res.error) throw new Error(res.error.message || "Invalid 6-digit TOTP code");
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "2FA verification failed");
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlockWorkspace() {
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/security/verify-session", { method: "POST" });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error || "Security gate requirements not yet satisfied.");
      }
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to unlock workspace");
    } finally {
      setBusy(false);
    }
  }

  const readyToUnlock = Boolean(status?.hasPasskey && status?.has2FA);

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)] px-6 py-12 text-[var(--color-text-primary)]">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-[var(--radius-modal)] border border-[var(--color-status-critical)]/50 bg-[var(--color-status-critical)]/10 p-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[var(--color-status-critical)]">
            <Lock className="h-4 w-4" />
            <span>Account Restricted — Mandatory Security Gate</span>
          </div>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            Dev Tower enforces a zero-bypass policy. All dashboards, .env vault access, backups,
            Mobile pairing, CLI logins, and MCP tokens remain blocked until BOTH Passkey and 2FA
            are active.
          </p>
        </div>

        {/* Step 1: Passkey */}
        <section className="rounded-[var(--radius-card)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Fingerprint className="h-5 w-5 text-[var(--color-accent-primary)]" />
              <h2 className="text-sm font-semibold">Step 1: Enroll Hardware / OS Passkey</h2>
            </div>
            {status?.hasPasskey ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-status-healthy)]/15 px-2.5 py-0.5 text-xs text-[var(--color-status-healthy)]">
                <CheckCircle2 className="h-3.5 w-3.5" /> Enrolled
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-status-warning)]/15 px-2.5 py-0.5 text-xs text-[var(--color-status-warning)]">
                <ShieldAlert className="h-3.5 w-3.5" /> Required
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input
              value={passkeyName}
              onChange={(e) => setPasskeyName(e.target.value)}
              placeholder="Passkey label (e.g. Windows Hello / MacBook)"
              className="flex-1 rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleEnrollPasskey}
              className="rounded-[var(--radius-control)] bg-[var(--color-accent-primary)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
            >
              Register Passkey
            </button>
          </div>
        </section>

        {/* Step 2: 2FA TOTP */}
        <section className="rounded-[var(--radius-card)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-5 w-5 text-[var(--color-accent-primary)]" />
              <h2 className="text-sm font-semibold">
                Step 2: Enable 2FA (TOTP Authenticator + Recovery Codes)
              </h2>
            </div>
            {status?.has2FA ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-status-healthy)]/15 px-2.5 py-0.5 text-xs text-[var(--color-status-healthy)]">
                <CheckCircle2 className="h-3.5 w-3.5" /> Active
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-status-warning)]/15 px-2.5 py-0.5 text-xs text-[var(--color-status-warning)]">
                <ShieldAlert className="h-3.5 w-3.5" /> Required
              </span>
            )}
          </div>

          {!status?.has2FA && (
            <div className="mt-4 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Confirm account password to generate 2FA secret"
                  className="flex-1 rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  disabled={busy || !password}
                  onClick={handleStart2FA}
                  className="rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] px-4 py-2 text-xs font-medium hover:bg-[var(--color-bg-elevated)]/80 disabled:opacity-50"
                >
                  Generate 2FA Secret
                </button>
              </div>

              {totpUri && (
                <div className="space-y-3 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-3 text-xs">
                  <div>
                    <p className="font-medium text-[var(--color-text-primary)]">
                      Add this TOTP URI to Google Authenticator / 1Password:
                    </p>
                    <code className="font-mono-tabular mt-1 block break-all rounded bg-[var(--color-bg-surface)] p-2 text-[11px] text-[var(--color-status-redacted)]">
                      {totpUri}
                    </code>
                  </div>

                  {backupCodes.length > 0 && (
                    <div>
                      <p className="font-medium text-[var(--color-status-warning)]">
                        Save your Recovery Codes offline:
                      </p>
                      <div className="font-mono-tabular mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {backupCodes.map((c) => (
                          <span
                            key={c}
                            className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-2 py-1 text-center text-[11px]"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                      placeholder="Enter 6-digit code"
                      maxLength={6}
                      className="font-mono-tabular w-44 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={busy || totpCode.length < 6}
                      onClick={handleConfirm2FA}
                      className="rounded-[var(--radius-control)] bg-[var(--color-status-healthy)] px-4 py-1.5 text-xs font-medium text-black disabled:opacity-50"
                    >
                      Verify & Activate 2FA
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {error && (
          <div className="rounded-[var(--radius-control)] border border-[var(--color-status-critical)]/50 bg-[var(--color-status-critical)]/10 p-3 text-xs text-[var(--color-status-critical)]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <ShieldCheck className="h-4 w-4 text-[var(--color-status-healthy)]" />
            <span>
              {readyToUnlock
                ? "All mandatory security protections are active."
                : "Complete both Step 1 and Step 2 to unlock Dev Tower."}
            </span>
          </div>
          <button
            type="button"
            disabled={!readyToUnlock || busy}
            onClick={handleUnlockWorkspace}
            className="rounded-[var(--radius-control)] bg-[var(--color-status-healthy)] px-4 py-2 text-xs font-semibold text-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            Unlock Dev Tower
          </button>
        </div>
      </div>
    </div>
  );
}
