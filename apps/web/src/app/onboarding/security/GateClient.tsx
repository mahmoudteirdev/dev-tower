"use client";

import { CheckCircle, Copy } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { QrCode } from "@/components/QrCode";
import { Alert, Button, Field, IconButton, OtpInput, Steps } from "@/components/ui";
import { authClient } from "@/lib/auth-client";

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data;
}

/** Runs a POST once when a step opens; the ref keeps dev Strict Mode from sending it twice. */
function usePostOnce<T>(url: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    post<T>(url).then(setData, (e: Error) => setError(e.message));
  }, [url]);
  return { data, error };
}

const STEPS = [
  { name: "Passkey", help: "Touch ID, Windows Hello or a security key.", done: "Created" },
  { name: "Authenticator app", help: "Scan the QR, then enter the 6-digit code.", done: "Linked" },
  { name: "Recovery codes", help: "10 single-use codes. Save them somewhere safe.", done: "Saved" },
];

export function GateClient({ step, email, replaceTotp }: { step: number; email: string; replaceTotp: boolean }) {
  const router = useRouter();

  async function signOut() {
    await authClient.signOut();
    router.push("/sign-in");
  }

  return (
    <div className="ui-col" style={{ gap: 24 }}>
      <div className="ui-col" style={{ gap: 8 }}>
        <h1 className="t-title">{step === 3 ? "Your account is secured" : "Secure your account"}</h1>
        {step < 3 && (
          <p style={{ maxWidth: "70ch", textWrap: "pretty" }}>
            Dev Tower holds your secrets and database access, so nothing opens until you have a Passkey and 2FA.
          </p>
        )}
      </div>

      <div className="dt-with-steps">
        <Steps label="Security setup" current={step} steps={STEPS.map((s, i) => ({ name: s.name, help: i < step ? s.done : s.help }))} />

        <section className="ui-col" style={{ gap: 16 }}>
          {step === 0 && <PasskeyStep />}
          {step === 1 && <TotpStep />}
          {step === 2 && <CodesStep />}
          {step === 3 && (
            <>
              {replaceTotp ? (
                <Alert
                  tone="warn"
                  title="Lost your phone too?"
                  body="Your 2FA codes still come from the old app. Replace it now, or your next sign-in will need another recovery code."
                  action={<Link className="dt-btn dt-btn-sm" href="/settings/security">Replace 2FA app</Link>}
                />
              ) : (
                <p>Dev Tower is unlocked on this account.</p>
              )}
              <div className="ui-row">
                <Link className="dt-btn dt-btn-primary" href="/">
                  Open Command Center
                </Link>
              </div>
            </>
          )}
        </section>
      </div>

      <p className="t-sm c-muted">
        Signed in as {email}.{" "}
        <button type="button" className="ui-linkbtn" onClick={signOut}>
          Sign out
        </button>
      </p>
    </div>
  );
}

function PasskeyStep() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const { error } = await authClient.passkey.addPasskey({ name: name.trim() || undefined });
    if (error) {
      setError(error.message ?? "The Passkey wasn't created. Try again.");
      setBusy(false);
      return;
    }
    router.refresh();
  }

  return (
    <form className="ui-col" style={{ gap: 16 }} onSubmit={create}>
      <h2 className="t-heading">Create a Passkey</h2>
      <p style={{ maxWidth: "65ch" }}>
        Your browser will ask for Touch ID, Windows Hello or a security key. Nothing leaves this device but a public key.
      </p>
      <div style={{ maxWidth: 360 }}>
        <Field
          label="Device name"
          placeholder="e.g. Work laptop"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={error}
        />
      </div>
      <div className="ui-row">
        <Button type="submit" variant="primary" loading={busy} loadingLabel="Waiting for your Passkey…">
          Create Passkey
        </Button>
      </div>
    </form>
  );
}

function TotpStep() {
  const router = useRouter();
  const setup = usePostOnce<{ totpURI: string }>("/api/security/totp/setup");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const secret = setup.data ? (new URL(setup.data.totpURI).searchParams.get("secret") ?? "") : "";

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (code.length !== 6) return;
    setBusy(true);
    setError(undefined);
    try {
      await post("/api/security/totp/verify", { code });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setCode("");
      setBusy(false);
    }
  }

  return (
    <>
      <h2 className="t-heading">Set up your authenticator</h2>
      {setup.error && <Alert tone="danger" title="Couldn't start 2FA setup" body={setup.error} />}
      {setup.data && (
        <div className="ui-row ui-wrap" style={{ gap: 24, alignItems: "start" }}>
          <QrCode text={setup.data.totpURI} label="TOTP QR code" />
          <form className="ui-col" style={{ gap: 16, flex: "1 1 260px" }} onSubmit={verify}>
            <div className="dt-field">
              <span className="dt-field-label">Or enter this key</span>
              <div className="ui-row">
                <code className="t-code" style={{ overflowWrap: "anywhere" }}>
                  {secret.match(/.{1,4}/g)?.join(" ")}
                </code>
                <IconButton
                  label="Copy setup key"
                  icon={<Copy className="dt-icon" aria-hidden />}
                  onClick={() => void navigator.clipboard.writeText(secret)}
                />
              </div>
            </div>
            <div className="dt-field">
              <span className="dt-field-label" aria-hidden>
                6-digit code
              </span>
              <OtpInput
                value={code}
                onChange={setCode}
                label="6-digit code from your authenticator app"
                invalid={Boolean(error)}
                describedBy={error ? "gate-totp-error" : undefined}
              />
              {error && (
                <p id="gate-totp-error" className="dt-field-error" role="alert">
                  {error}
                </p>
              )}
            </div>
            <div className="ui-row">
              <Button type="submit" variant="primary" loading={busy} loadingLabel="Checking…" disabled={code.length !== 6}>
                Verify code
              </Button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

function CodesStep() {
  const router = useRouter();
  const codes = usePostOnce<{ codes: string[] }>("/api/security/recovery-codes");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const text = codes.data?.codes.join("\n") ?? "";

  function download() {
    const url = URL.createObjectURL(new Blob([`Dev Tower recovery codes\n\n${text}\n`], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "dev-tower-recovery-codes.txt" });
    a.click();
    URL.revokeObjectURL(url);
  }

  async function saved() {
    setBusy(true);
    setError(undefined);
    try {
      await post("/api/security/recovery-codes/saved");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <h2 className="t-heading">Save your recovery codes</h2>
      <p style={{ maxWidth: "65ch" }}>
        Each works once if you lose your Passkey and phone. Store them in your password manager. We won’t show them
        again.
      </p>
      {codes.error && <Alert tone="danger" title="Couldn't create recovery codes" body={codes.error} />}
      {error && <Alert tone="danger" title="Not saved" body={error} />}
      {codes.data && (
        <>
          <div
            className="ui-sunken"
            style={{
              padding: 16,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))",
              gap: "8px 16px",
            }}
          >
            {codes.data.codes.map((c) => (
              <code key={c} className="t-code">
                {c}
              </code>
            ))}
          </div>
          <div className="ui-row ui-wrap">
            <Button onClick={download}>Download .txt</Button>
            <Button
              icon={copied ? <CheckCircle className="dt-icon" aria-hidden /> : undefined}
              onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
            >
              {copied ? "Copied" : "Copy all"}
            </Button>
            <Button variant="primary" loading={busy} loadingLabel="Saving…" onClick={saved}>
              I saved these codes
            </Button>
          </div>
        </>
      )}
    </>
  );
}
