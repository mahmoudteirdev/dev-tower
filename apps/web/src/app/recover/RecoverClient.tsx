"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { plural } from "@/components/project-issues";
import { Button, Field } from "@/components/ui";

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
    <div className="ui-narrow">
      {codesLeft === null ? (
        <>
          <h1 className="t-title">Recover your account</h1>
          <p>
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
          <Link href="/recover/email" className="t-sm">No codes left? Start 72-hour recovery</Link>
          <Link href="/sign-in" className="t-sm">Back to sign in</Link>
        </>
      ) : (
        <>
          <h1 className="t-title">Code accepted, {plural(codesLeft, "code")} left</h1>
          <p role="status">
            For your safety, your old Passkeys were removed and every other session was signed out. Secrets stay locked until you create a new Passkey.
          </p>
          <Link className="dt-btn dt-btn-primary dt-btn-touch" href="/onboarding/security" style={{ width: "100%" }}>
            Create a new Passkey
          </Link>
          {codesLeft <= 3 && (
            <p className="c-warn">
              Few codes left. After your new Passkey, make new codes in Settings › Security.
            </p>
          )}
        </>
      )}
    </div>
  );
}
