"use client";

import { Fingerprint, KeyRound, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function finalizePostAuthRedirect() {
    const res = await fetch("/api/security/status");
    const status = await res.json();
    if (!status.hasPasskey || !status.has2FA) {
      router.push("/onboarding/security");
      return;
    }
    const verifyRes = await fetch("/api/security/verify-session", { method: "POST" });
    if (verifyRes.ok) {
      router.push("/");
    } else {
      router.push("/onboarding/security");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "signup") {
        const res = await authClient.signUp.email({ email, password, name: name || email });
        if (res.error) throw new Error(res.error.message || "Sign up failed");
        router.push("/onboarding/security");
        return;
      }

      const res = await authClient.signIn.email({ email, password });
      if (res.error) throw new Error(res.error.message || "Sign in failed");

      // Check if 2FA challenge was triggered by Better Auth
      if ((res.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
        setNeedsTotp(true);
        return;
      }
      await finalizePostAuthRedirect();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  async function handlePasskeySignIn() {
    setError(null);
    setLoading(true);
    try {
      const res = await authClient.signIn.passkey();
      if (res.error) throw new Error(res.error.message || "Passkey verification failed");
      await finalizePostAuthRedirect();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Passkey sign-in failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyTotp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authClient.twoFactor.verifyTotp({ code: totpCode.trim() });
      if (res.error) throw new Error(res.error.message || "Invalid 2FA code");
      await finalizePostAuthRedirect();
    } catch (err) {
      setError(err instanceof Error ? err.message : "2FA verification failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg-canvas)] p-6">
      <div className="w-full max-w-md rounded-[var(--radius-modal)] border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--color-accent-primary)]/20 text-[var(--color-accent-primary)]">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold">Dev Tower Access Gate</h1>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Passkey + 2FA TOTP mandatory for every account
            </p>
          </div>
        </div>

        <div className="mb-5 rounded-[var(--radius-card)] border border-[var(--color-status-warning)]/40 bg-[var(--color-status-warning)]/10 p-3 text-xs text-[var(--color-status-warning)]">
          <div className="flex items-center gap-2 font-medium">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Zero-Bypass Policy Active</span>
          </div>
          <p className="mt-1 text-[var(--color-text-secondary)]">
            New accounts are locked until both a Passkey and 2FA Authenticator are enrolled.
          </p>
        </div>

        {needsTotp ? (
          <form onSubmit={handleVerifyTotp} className="space-y-4">
            <label className="block text-xs text-[var(--color-text-secondary)]">
              Enter 6-digit 2FA Authenticator Code
              <input
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456"
                maxLength={6}
                className="font-mono-tabular mt-1.5 w-full rounded-[var(--radius-control)] border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-sm tracking-widest"
                required
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-[var(--radius-control)] bg-[var(--color-accent-primary)] py-2 text-sm font-medium text-white hover:bg-[var(--color-accent-hover)]"
            >
              {loading ? "Verifying..." : "Verify 2FA & Enter"}
            </button>
          </form>
        ) : (
          <>
            <button
              type="button"
              onClick={handlePasskeySignIn}
              disabled={loading}
              className="mb-4 flex w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-[var(--color-status-healthy)]/50 bg-[var(--color-status-healthy)]/10 py-2.5 text-sm font-medium text-[var(--color-status-healthy)] hover:bg-[var(--color-status-healthy)]/20"
            >
              <Fingerprint className="h-4 w-4" />
              Sign in with Passkey
            </button>

            <div className="my-4 flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
              <div className="h-px flex-1 bg-[var(--color-border-subtle)]" />
              <span>or email & password</span>
              <div className="h-px flex-1 bg-[var(--color-border-subtle)]" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === "signup" && (
                <input
                  type="text"
                  placeholder="Full Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2 text-sm"
                  required
                />
              )}
              <input
                type="email"
                placeholder="developer@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2 text-sm"
                required
              />
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2 text-sm"
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-[var(--radius-control)] bg-[var(--color-accent-primary)] py-2 text-sm font-medium text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
              >
                {loading
                  ? "Processing..."
                  : mode === "signin"
                    ? "Sign In"
                    : "Create Account (Starts Security Onboarding)"}
              </button>
            </form>

            <div className="mt-4 flex items-center justify-between text-xs text-[var(--color-text-secondary)]">
              <button
                type="button"
                onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
                className="hover:text-[var(--color-text-primary)] underline"
              >
                {mode === "signin" ? "Need an account? Sign up" : "Already enrolled? Sign in"}
              </button>
              <Link href="/" className="inline-flex items-center gap-1 hover:text-[var(--color-text-primary)]">
                <KeyRound className="h-3 w-3" />
                Demo Preview
              </Link>
            </div>
          </>
        )}

        {error && (
          <div className="mt-4 rounded-[var(--radius-control)] border border-[var(--color-status-critical)]/50 bg-[var(--color-status-critical)]/10 p-2.5 text-xs text-[var(--color-status-critical)]">
            {error}
          </div>
        )}

        <div className="mt-5 flex items-center gap-2 border-t border-[var(--color-border-subtle)] pt-3 text-[11px] text-[var(--color-text-muted)]">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-status-healthy)]" />
          <span>Protected by WebAuthn Passkeys + TOTP + AES-256-GCM Vault</span>
        </div>
      </div>
    </div>
  );
}
