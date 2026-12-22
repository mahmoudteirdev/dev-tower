"use client";

import { startAuthentication, type AuthenticationResponseJSON } from "@simplewebauthn/browser";
import { Key } from "@phosphor-icons/react/dist/ssr";
import { useEffect, useState, type ReactNode } from "react";
import { Button, Dialog, OtpInput } from "@/components/ui";

/** Sent as `stepUp` with the guarded request; checked by requireStepUp on the server. */
export type StepUpProof =
  | { method: "totp"; code: string }
  | { method: "passkey"; challengeId: string; response: AuthenticationResponseJSON };

export interface StepUpFailure {
  error: string;
  /** The server's error code: tells a wrong proof from a refused action. */
  code?: string;
  lockedUntil?: string;
}

/**
 * POSTs a guarded request with its step-up proof. Resolves with the JSON body,
 * or with a failure (wrong code, locked, action refused) for the dialog to show.
 */
export async function stepUpRequest<T>(
  url: string,
  body: object,
  proof: StepUpProof,
): Promise<{ data: T } | StepUpFailure> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, stepUp: proof }),
  });
  const data = (await res.json().catch(() => ({}))) as T & Partial<StepUpFailure>;
  if (!res.ok) return { error: data.error ?? "That didn't work. Try again.", code: data.code, lockedUntil: data.lockedUntil };
  return { data };
}

export interface StepUpDialogProps {
  open: boolean;
  onClose: () => void;
  /** What needs proof, e.g. "Revealing STRIPE_SECRET_KEY". */
  reason: ReactNode;
  /**
   * Runs the guarded action with the proof. Resolve with a failure to keep the
   * dialog open and show it; resolve with nothing once the action is done.
   */
  onVerify: (proof: StepUpProof) => Promise<StepUpFailure | void>;
}

/**
 * Step-up: Passkey or the 6-digit code, for exactly one action. Wrong codes
 * clear the cells and say how many tries are left; three lock it for 60s.
 */
export function StepUpDialog({ open, onClose, reason, onVerify }: StepUpDialogProps) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"code" | "passkey" | null>(null);
  const [error, setError] = useState<string>();
  const [lockedUntil, setLockedUntil] = useState<number>();
  const locked = lockedUntil !== undefined;

  useEffect(() => {
    if (lockedUntil === undefined) return;
    const t = setTimeout(() => setLockedUntil(undefined), Math.max(0, lockedUntil - Date.now()));
    return () => clearTimeout(t);
  }, [lockedUntil]);

  function close() {
    setCode("");
    setError(undefined);
    onClose();
  }

  async function run(proof: StepUpProof) {
    const failure = await onVerify(proof);
    if (failure) {
      setError(failure.error);
      setCode("");
      if (failure.lockedUntil) setLockedUntil(Date.parse(failure.lockedUntil));
      return;
    }
    setCode("");
    setError(undefined);
  }

  async function verifyCode() {
    if (code.length !== 6 || busy || locked) return;
    setBusy("code");
    setError(undefined);
    await run({ method: "totp", code });
    setBusy(null);
  }

  async function verifyPasskey() {
    setBusy("passkey");
    setError(undefined);
    try {
      const res = await fetch("/api/security/step-up/options", { method: "POST" });
      const data = (await res.json()) as { challengeId: string; options: Parameters<typeof startAuthentication>[0]["optionsJSON"]; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Couldn't start the Passkey check.");
      } else {
        const response = await startAuthentication({ optionsJSON: data.options });
        await run({ method: "passkey", challengeId: data.challengeId, response });
      }
    } catch {
      // Cancelled or timed out in the browser's Passkey prompt; nothing reached the server.
      setError("The Passkey check didn't finish. Try again or enter a code.");
    }
    setBusy(null);
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Verify it's you"
      primary={{
        label: "Verify",
        variant: "vault",
        disabled: code.length !== 6 || locked || busy === "passkey",
        loading: busy === "code",
        loadingLabel: "Checking…",
      }}
      onConfirm={verifyCode}
    >
      <p className="t-sm">{reason} needs a Passkey or your 6-digit code.</p>
      <Button
        variant="primary"
        icon={<Key className="dt-icon" aria-hidden />}
        loading={busy === "passkey"}
        loadingLabel="Waiting for your Passkey…"
        disabled={locked || busy === "code"}
        onClick={verifyPasskey}
      >
        Use Passkey
      </Button>
      <div className="dt-divider">or enter a code</div>
      <OtpInput
        value={code}
        onChange={setCode}
        label="6-digit code from your authenticator app"
        invalid={Boolean(error)}
        disabled={locked}
        describedBy={error ? "step-up-error" : undefined}
      />
      {error && (
        <p id="step-up-error" className="dt-field-error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
