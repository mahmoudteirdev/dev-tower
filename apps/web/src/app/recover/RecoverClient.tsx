"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alert, Button, Field } from "@/components/ui";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Auth-Recover: email + one of the 10 recovery codes saved during setup. */
export function RecoverClient() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [codesLeft, setCodesLeft] = useState<number | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!EMAIL.test(email.trim()) || !code.trim()) return;
    setBusy(true);
    setError(undefined);
    const res = await fetch("/api/auth/recover/code", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: email.trim(), code: code.trim() }),
    });
    const body = (await res.json().catch(() => ({}))) as { codesLeft?: number; message?: string };
    setBusy(false);
    if (res.ok && typeof body.codesLeft === "number") {
      setCodesLeft(body.codesLeft);
      setCode("");
      return;
    }
    setError(body.message ?? "Couldn’t check the code. Try again.");
    setCode("");
  }

  return (
    <div className="dt-panel ui-content" style={{ width: 440, maxWidth: "100%", padding: 32, gap: 16 }}>
      {codesLeft === null ? (
        <>
          <h1 className="t-title">Recover your account</h1>
          <p className="t-sm c-muted" style={{ margin: 0 }}>
            Enter one of the 10 recovery codes you saved during setup. Each code works once.
          </p>
          <form className="ui-col" style={{ gap: 16 }} onSubmit={submit}>
            <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Field
              label="Recovery code"
              autoComplete="one-time-code"
              spellCheck={false}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              error={error}
              style={{ fontFamily: "var(--font-mono)" }}
              required
            />
            <Button type="submit" variant="primary" size="touch" loading={busy} loadingLabel="Checking…" disabled={!EMAIL.test(email.trim()) || !code.trim()} style={{ width: "100%" }}>
              Use recovery code
            </Button>
          </form>
          <div className="dt-divider">no codes left?</div>
          <Link href="/recover/email" className="t-sm">Start 72-hour recovery</Link>
          <Link href="/sign-in" className="t-sm">Back to sign in</Link>
        </>
      ) : (
        <>
          <Alert
            tone="ok"
            title={`Code accepted · ${codesLeft} ${codesLeft === 1 ? "code" : "codes"} left`}
            body="For your safety, your old Passkeys were removed and every other session was signed out. Secrets stay locked until you enroll a new Passkey."
          />
          <Link className="dt-btn dt-btn-primary dt-btn-touch" href="/onboarding/security" style={{ width: "100%" }}>
            Enroll a new Passkey
          </Link>
          {codesLeft <= 3 && (
            <p className="t-sm c-muted" style={{ margin: 0 }}>
              Few codes left. After your new Passkey, make new codes in Settings › Security.
            </p>
          )}
        </>
      )}
    </div>
  );
}
