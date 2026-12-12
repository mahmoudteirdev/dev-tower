"use client";

import { CircleCheck, Copy, Fingerprint } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { encode } from "uqr";
import { Alert, Badge, Button, Field, IconButton, OtpInput, Steps } from "@/components/ui";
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
  { name: "Passkey", help: "Touch ID, Windows Hello or a security key.", done: "Passkey created" },
  { name: "2FA TOTP", help: "Scan the QR, then enter the 6-digit code.", done: "Authenticator linked" },
  { name: "Recovery codes", help: "10 single-use codes. Save them somewhere safe.", done: "Saved · 10 codes" },
];

export function GateClient({ step, email }: { step: number; email: string }) {
  const router = useRouter();

  async function signOut() {
    await authClient.signOut();
    router.push("/sign-in");
  }

  return (
    <div className="ui-col" style={{ gap: 24, maxWidth: 760, width: "100%", margin: "0 auto" }}>
      <div className="ui-col" style={{ gap: 8 }}>
        <span className="t-label c-vault">REQUIRED BEFORE ANYTHING ELSE</span>
        <h1 className="t-title">Secure your account</h1>
        <p className="t-body c-muted">
          Dev Tower holds your secrets and database access. A Passkey and 2FA TOTP are both required to open the
          dashboard, pair mobile, sign in the CLI or mint MCP tokens.
        </p>
      </div>

      <Steps
        label="Security setup"
        current={step}
        steps={STEPS.map((s, i) => ({
          name: s.name,
          help: i < step ? s.done : s.help,
          action:
            i < step ? (
              <Badge tone="ok">VERIFIED</Badge>
            ) : i === step ? (
              <Badge tone="vault">CURRENT</Badge>
            ) : (
              <Badge>LOCKED</Badge>
            ),
        }))}
      />

      <section className="dt-panel" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
        {step === 0 && <PasskeyStep />}
        {step === 1 && <TotpStep />}
        {step === 2 && <CodesStep />}
        {step === 3 && (
          <>
            <Alert tone="ok" title="AAL2 reached" body="Passkey and 2FA verified. Dev Tower is unlocked on this account." />
            <div className="ui-row">
              <Link className="dt-btn dt-btn-primary" href="/">
                Open Command Center
              </Link>
            </div>
          </>
        )}
      </section>

      <p className="t-sm c-muted">
        Signed in as <code className="dt-code">{email}</code>.{" "}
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
      <div className="ui-row" style={{ gap: 16, alignItems: "start" }}>
        <div
          aria-hidden
          style={{
            width: 48,
            height: 48,
            borderRadius: 10,
            background: "var(--vault-soft)",
            color: "var(--vault)",
            display: "grid",
            placeItems: "center",
            flex: "none",
          }}
        >
          <Fingerprint className="dt-icon" />
        </div>
        <div className="ui-col" style={{ gap: 4 }}>
          <h2 className="t-heading">Create a Passkey</h2>
          <p className="t-sm c-muted">
            Your browser will ask for Touch ID, Windows Hello or a security key. Nothing leaves this device but a public
            key.
          </p>
        </div>
      </div>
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

/** Square QR from the otpauth:// URI, drawn as one SVG path. */
function QrCode({ text }: { text: string }) {
  const { data, size } = encode(text, { border: 0 });
  let d = "";
  data.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x} ${y}h1v1h-1z`)));
  return (
    <svg
      role="img"
      aria-label="TOTP QR code"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      style={{
        width: 168,
        height: 168,
        padding: 12,
        boxSizing: "border-box",
        background: "#ffffff",
        borderRadius: 6,
        flex: "none",
      }}
    >
      <path d={d} fill="#14171c" />
    </svg>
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
          <QrCode text={setup.data.totpURI} />
          <form className="ui-col" style={{ gap: 16, flex: "1 1 260px" }} onSubmit={verify}>
            <div className="dt-field">
              <span className="dt-field-label">Or enter this key</span>
              <div className="ui-row">
                <code className="dt-code" style={{ fontSize: 13, padding: "6px 10px" }}>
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
      <p className="t-sm c-muted">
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
              icon={copied ? <CircleCheck className="dt-icon" aria-hidden /> : undefined}
              onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true))}
            >
              {copied ? "Copied" : "Copy all"}
            </Button>
            <span className="ui-grow" />
            <Button variant="primary" loading={busy} loadingLabel="Saving…" onClick={saved}>
              I saved these codes
            </Button>
          </div>
        </>
      )}
    </>
  );
}
