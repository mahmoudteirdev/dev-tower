"use client";

import { Key } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, OtpInput, TabPanel, Tabs } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_CODE_ERRORS: Record<string, string> = {
  INVALID_OTP: "Code didn't match. Check the newest email and try again.",
  OTP_EXPIRED: "That code expired. Send a new code.",
  TOO_MANY_ATTEMPTS: "Too many tries. Send a new code.",
};
const TABS = [
  { id: "in", label: "Sign in" },
  { id: "up", label: "Create account" },
];

/**
 * Auth-SignIn: Passkey, then the 6-digit TOTP code. New accounts confirm their
 * email with a 6-digit code and go on to the security gate. No passwords.
 */
export function SignInClient({ needTotp, email, emailLogged }: { needTotp: boolean; email?: string; emailLogged: boolean }) {
  const [tab, setTab] = useState("in");
  // Halfway through signing in there's nothing to switch to.
  if (needTotp) {
    return (
      <div className="ui-narrow">
        <SignIn needTotp email={email} />
      </div>
    );
  }
  return (
    <div className="ui-narrow" style={{ gap: 24 }}>
      <Tabs idPrefix="auth" label="Account" items={TABS} active={tab} onChange={setTab} />
      <TabPanel idPrefix="auth" id="in" active={tab}>
        <SignIn needTotp={false} />
      </TabPanel>
      <TabPanel idPrefix="auth" id="up" active={tab}>
        <CreateAccount emailLogged={emailLogged} />
      </TabPanel>
    </div>
  );
}

function SignIn({ needTotp, email }: { needTotp: boolean; email?: string }) {
  const router = useRouter();
  // Separate flags: after a Passkey sign-in this component stays mounted for the TOTP step.
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string>();
  const [code, setCode] = useState("");

  async function passkey() {
    setBusy(true);
    setError(undefined);
    const { error } = await authClient.signIn.passkey();
    if (error) {
      setError(error.message ?? "Passkey sign-in didn't finish. Try again.");
      setBusy(false);
      return;
    }
    // The server page decides what's next: the TOTP step, the gate or the app.
    router.refresh();
  }

  async function verify(e?: FormEvent) {
    e?.preventDefault();
    if (code.length !== 6) return;
    setChecking(true);
    setError(undefined);
    const res = await fetch("/api/security/totp/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
    if (res.ok) {
      router.refresh();
      return;
    }
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    setError(body.error ?? "Couldn't check the code. Try again.");
    setCode("");
    setChecking(false);
  }

  async function signOut() {
    await authClient.signOut();
    router.refresh();
  }

  return (
    <div className="ui-col" style={{ gap: 16 }}>
      <h1 className="t-title">{needTotp ? "Enter your 6-digit code" : "Sign in to Dev Tower"}</h1>
      {needTotp ? (
        <>
          <p>
            <span className="c-ok">Passkey verified.</span> The code is in your authenticator app.
          </p>
          <form className="ui-col" style={{ gap: 16 }} onSubmit={verify}>
            <div className="dt-field">
              <OtpInput
                value={code}
                onChange={setCode}
                label="2FA code from your authenticator app"
                invalid={Boolean(error)}
                describedBy={error ? "totp-error" : undefined}
              />
              {error && (
                <p id="totp-error" className="dt-field-error" role="alert">
                  {error}
                </p>
              )}
            </div>
            <Button type="submit" variant="primary" loading={checking} loadingLabel="Checking…" disabled={code.length !== 6} style={{ width: "100%" }}>
              Verify and continue
            </Button>
          </form>
          <p className="t-sm c-muted">
            Signed in as {email}.{" "}
            <button type="button" className="ui-linkbtn" onClick={signOut}>
              Not you? Sign out
            </button>
          </p>
        </>
      ) : (
        <>
          <Button
            variant="primary"
            size="touch"
            icon={<Key className="dt-icon" aria-hidden />}
            loading={busy}
            loadingLabel="Waiting for your Passkey…"
            onClick={passkey}
            style={{ width: "100%" }}
          >
            Sign in with Passkey
          </Button>
          {error && (
            <p className="dt-field-error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
      <Link href="/recover" className="t-sm">
        Lost your Passkey or phone? Use a recovery code
      </Link>
    </div>
  );
}

function CreateAccount({ emailLogged }: { emailLogged: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [sentTo, setSentTo] = useState<string>();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const valid = EMAIL.test(email.trim()) && name.trim().length > 0;

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(undefined);
    const to = email.trim().toLowerCase();
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email: to, type: "sign-in" });
    setBusy(false);
    if (error) {
      setError(error.message ?? "Couldn't send the code. Try again.");
      return;
    }
    setCode("");
    setSentTo(to);
  }

  async function confirm(e?: FormEvent) {
    e?.preventDefault();
    if (!sentTo || code.length !== 6) return;
    setBusy(true);
    setError(undefined);
    const { error } = await authClient.signIn.emailOtp({ email: sentTo, otp: code, name: name.trim() });
    if (error) {
      setError((error.code && EMAIL_CODE_ERRORS[error.code]) ?? error.message ?? "Code didn't match. Try again.");
      setCode("");
      setBusy(false);
      return;
    }
    router.push("/onboarding/security");
  }

  if (sentTo) {
    return (
      <form className="ui-col" style={{ gap: 16 }} onSubmit={confirm}>
        <h1 className="t-title">Check your email</h1>
        <p>
          We sent a 6-digit code to <strong>{sentTo}</strong>. It works for 5 minutes.
        </p>
        <div className="dt-field">
          <OtpInput
            value={code}
            onChange={setCode}
            label="Code from the email"
            invalid={Boolean(error)}
            describedBy={error ? "email-code-error" : undefined}
          />
          {error && (
            <p id="email-code-error" className="dt-field-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <Button type="submit" variant="primary" loading={busy} loadingLabel="Checking…" disabled={code.length !== 6} style={{ width: "100%" }}>
          Continue to security setup
        </Button>
        <div className="ui-row ui-wrap">
          <Button variant="ghost" size="sm" onClick={() => sendCode()} disabled={busy}>
            Send a new code
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setSentTo(undefined)} disabled={busy}>
            Use a different email
          </Button>
        </div>
        {emailLogged && (
          <p className="t-sm c-muted">Development: no email is sent; the code is printed in the dev server log.</p>
        )}
      </form>
    );
  }

  return (
    <form className="ui-col" style={{ gap: 16 }} onSubmit={sendCode}>
      <h1 className="t-title">Create your account</h1>
      <p>Next you’ll set up a Passkey and 2FA. Both are required before anything opens.</p>
      <Field label="Email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} error={error} />
      <Field label="Name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      <Button type="submit" variant="primary" loading={busy} loadingLabel="Sending code…" disabled={!valid} style={{ width: "100%" }}>
        Email me a code
      </Button>
      <p className="t-sm c-muted">
        Started setup before? Use the same email to finish it.
      </p>
    </form>
  );
}
