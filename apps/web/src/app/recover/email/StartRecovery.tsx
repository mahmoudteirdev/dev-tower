"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alert, Button, Field } from "@/components/ui";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Asks for the email, then says the same thing whether or not it has an account. */
export function StartRecovery() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) return;
    setBusy(true);
    setError(undefined);
    const res = await fetch("/api/recover/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: email.trim() }),
    });
    setBusy(false);
    if (res.ok) return setSent(true);
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    setError(body.error ?? "Couldn’t start the recovery. Try again.");
  }

  return (
    <>
      <h1 className="t-title">Recovery takes 72 hours</h1>
      <p className="t-sm c-muted" style={{ margin: 0 }}>
        Without a Passkey or a recovery code, we wait three days before letting anyone back in. That delay is what stops someone with your email from taking the account.
      </p>
      {sent ? (
        <Alert
          tone="ok"
          title="Check your email"
          body={`If ${email.trim()} has an account, we sent a link to start the 72 hours, and a link to cancel it.`}
        />
      ) : (
        <form className="ui-col" style={{ gap: 16 }} onSubmit={submit}>
          <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} required />
          <Button type="submit" variant="primary" size="touch" loading={busy} loadingLabel="Sending…" disabled={!EMAIL.test(email.trim())} style={{ width: "100%" }}>
            Start 72-hour recovery
          </Button>
        </form>
      )}
      <Link href="/recover" className="t-sm">Found a recovery code? Use it instead</Link>
    </>
  );
}
