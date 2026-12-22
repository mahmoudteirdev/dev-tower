"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { StepUpDialog, stepUpRequest, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Button, Field, Strip, StripList } from "@/components/ui";

type State = "CONNECTED" | "EXPIRED" | "SERVER" | "NONE";
type Kind = "s3" | "google_drive";

export interface StorageCard {
  state: State;
  bucket: string | null;
  region: string | null;
  endpoint: string | null;
  accessKey: string | null;
  email: string | null;
  testError: string | null;
  stored: string;
  tested: string | null;
  /** When its access ended, in words. */
  ended: string | null;
}

const STATE: Record<State, { className: string; label: string }> = {
  CONNECTED: { className: "t-sm c-ok", label: "Connected" },
  EXPIRED: { className: "t-sm c-danger", label: "Expired" },
  SERVER: { className: "t-sm c-muted", label: "Set up on this server" },
  NONE: { className: "t-sm c-muted", label: "Not set up" },
};
const FORM_ERRORS = new Set(["TEST_FAILED", "BAD_REQUEST", "ALREADY_CONNECTED"]);
const EMPTY = { bucket: "", region: "", endpoint: "", accessKeyId: "", secretAccessKey: "" };

/** The workspace's own S3 bucket and Google Drive, a strip each. */
export function StorageCards({ hasKit, canEdit, server, googleReady, s3, drive }: { hasKit: boolean; canEdit: boolean; server: string[]; googleReady: boolean; s3: StorageCard; drive: StorageCard }) {
  const router = useRouter();
  const [form, setForm] = useState<"connect" | "keys" | null>(null);
  const [values, setValues] = useState(EMPTY);
  const [proving, setProving] = useState<"s3" | "google" | null>(null);
  const [testing, setTesting] = useState<Kind | null>(null);
  const [leaving, setLeaving] = useState<Kind | null>(null);
  const [error, setError] = useState<string>();
  const [toGoogle, setToGoogle] = useState(false);

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value }));
  function close() {
    setForm(null);
    setValues(EMPTY);
  }
  const ready = values.accessKeyId.trim() && values.secretAccessKey.trim() && (form === "keys" || (values.bucket.trim() && values.region.trim()));

  async function verify(proof: StepUpProof) {
    setError(undefined);
    if (proving === "google") {
      const r = await stepUpRequest<{ url: string }>("/api/storage/google/connect", {}, proof);
      if ("error" in r) return r;
      setProving(null);
      setToGoogle(true);
      window.location.assign(r.data.url);
      return;
    }
    const r = await stepUpRequest(form === "keys" ? "/api/storage/s3/keys" : "/api/storage/s3", values, proof);
    if ("error" in r) {
      // A bucket or key problem is fixed in the form; only a failed proof stays in the dialog.
      if (!FORM_ERRORS.has(r.code ?? "")) return r;
      setProving(null);
      setError(r.error);
      return;
    }
    setProving(null);
    close();
    router.refresh();
  }

  async function post(url: string, kind: Kind) {
    setError(undefined);
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind }) });
    if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn’t work. Try again.");
    router.refresh();
  }
  async function test(kind: Kind) {
    setTesting(kind);
    await post("/api/storage/test", kind);
    setTesting(null);
  }
  async function leave(kind: Kind) {
    await post("/api/storage/disconnect", kind);
    setLeaving(null);
  }

  const lastTest = (c: StorageCard, kind: Kind) =>
    testing === kind ? "Uploading a 1 KiB test file…"
    : c.testError ? <span className="c-danger">Failed {c.tested}: {c.testError}</span>
    : c.tested ? `Passed ${c.tested}` : "—";

  const disconnectButton = (kind: Kind, name: string) => leaving !== kind && (
    <Button size="sm" variant="ghost" onClick={() => setLeaving(kind)} aria-label={`Disconnect ${name}`}>Disconnect</Button>
  );
  const disconnectQuestion = (kind: Kind, name: string) => leaving === kind && (
    <div className="strip-full ui-row ui-wrap" style={{ gap: 8 }}>
      <span style={{ flex: "1 1 320px" }}>
        Disconnect {name}? Its files stay, but Dev Tower can’t restore them until you connect the same one again. {hasKit ? "Your Recovery Kit still opens the ones made after it." : "Without a Recovery Kit, nothing else can."}
        {(kind === "s3" ? drive : s3).state === "NONE" && ` New backups go ${server.length ? `to the server’s ${server.join(" and ")}` : "nowhere until you connect storage"}.`}
      </span>
      <Button size="sm" onClick={() => setLeaving(null)}>Keep</Button>
      <Button size="sm" variant="danger" onClick={() => void leave(kind)}>Disconnect</Button>
    </div>
  );
  const nameCell = (name: string, c: StorageCard) => (
    <div className="ui-col" style={{ gap: 0 }}>
      <span className="strip-name">{name}</span>
      <span className={STATE[c.state].className}>{STATE[c.state].label}</span>
    </div>
  );
  const tone = (c: StorageCard) => (c.state === "EXPIRED" ? "danger" : c.testError ? "danger-soft" : undefined);

  const s3Connected = s3.state === "CONNECTED";
  const driveConnected = drive.state === "CONNECTED" || drive.state === "EXPIRED";
  return (
    <>
      {error && <Alert tone="danger" title={error} />}
      <StripList label="Your storage" columns="200px minmax(0, 1fr) auto" narrow="minmax(0, 1fr)">
        <Strip tone={tone(s3)}>
          {nameCell(s3.endpoint ? "S3-compatible" : "AWS S3", s3)}
          {s3Connected ? (
            <dl className="ui-dl">
              <dt>Bucket</dt><dd><code className="dt-code">{s3.bucket}</code></dd>
              <dt>Region</dt><dd><code className="dt-code">{s3.region}</code></dd>
              {s3.endpoint && <><dt>Endpoint</dt><dd><code className="dt-code">{s3.endpoint}</code></dd></>}
              <dt>Access key</dt><dd><code className="t-codesm">{s3.accessKey}</code></dd>
              <dt>Stored</dt><dd>{s3.stored}</dd>
              <dt>Last test</dt><dd role="status">{lastTest(s3, "s3")}</dd>
            </dl>
          ) : (
            <span>{s3.state === "SERVER" ? "Uses a bucket set up by whoever runs this server." : "Or a compatible service, such as Cloudflare R2."}</span>
          )}
          {canEdit && !form && (
            <span className="ui-row ui-wrap strip-end">
              {s3Connected ? (
                <>
                  <Button size="sm" loading={testing === "s3"} loadingLabel="Testing…" onClick={() => void test("s3")}>Test upload</Button>
                  <Button size="sm" onClick={() => setForm("keys")}>Replace keys</Button>
                  {disconnectButton("s3", "S3")}
                </>
              ) : (
                <Button size="sm" variant="primary" onClick={() => setForm("connect")}>Connect S3</Button>
              )}
            </span>
          )}
          {disconnectQuestion("s3", "S3")}
          {form && (
            <form
              className="strip-full ui-col"
              style={{ gap: 12, maxWidth: 480, paddingBlock: 8 }}
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                setError(undefined);
                setProving("s3");
              }}
            >
              {form === "connect" && (
                <>
                  <Field label="Bucket" value={values.bucket} onChange={set("bucket")} spellCheck={false} placeholder="my-backups" />
                  <Field label="Region" value={values.region} onChange={set("region")} spellCheck={false} placeholder="eu-central-1" />
                  <Field label="Endpoint (not for AWS)" value={values.endpoint} onChange={set("endpoint")} spellCheck={false} placeholder="https://<account>.r2.cloudflarestorage.com" />
                </>
              )}
              <Field label="Access key ID" value={values.accessKeyId} onChange={set("accessKeyId")} spellCheck={false} autoComplete="off" />
              <Field label="Secret access key" type="password" pasteOnly value={values.secretAccessKey} onChange={set("secretAccessKey")} help="Paste it. The key needs s3:PutObject and s3:GetObject on this bucket." />
              <span className="ui-row" style={{ gap: 8 }}>
                <Button type="submit" variant="vault" disabled={!ready}>{form === "keys" ? "Verify and replace" : "Verify and connect"}</Button>
                <Button variant="ghost" onClick={close}>Cancel</Button>
              </span>
            </form>
          )}
        </Strip>

        <Strip tone={tone(drive)}>
          {nameCell("Google Drive", drive)}
          {driveConnected ? (
            <div className="ui-col" style={{ gap: 8 }}>
              {drive.state === "EXPIRED" && <strong>Access ended {drive.ended}. New backups don’t reach it until you reconnect.</strong>}
              <dl className="ui-dl">
                <dt>Account</dt><dd>{drive.email ?? "—"}</dd>
                <dt>Folder</dt><dd><code className="dt-code">Drive › Dev Tower Backups</code></dd>
                <dt>Stored</dt><dd>{drive.stored}</dd>
                <dt>Last test</dt><dd role="status">{lastTest(drive, "google_drive")}</dd>
              </dl>
            </div>
          ) : (
            <span>
              {drive.state === "SERVER" ? "Uses a Google Drive set up by whoever runs this server."
                : googleReady ? "Dev Tower only sees the files it creates."
                : "Not available on this server yet: whoever runs it has to add a Google Cloud client first."}
            </span>
          )}
          {canEdit && (googleReady || driveConnected) && (
            <span className="ui-row ui-wrap strip-end">
              {googleReady && (
                <Button size="sm" loading={toGoogle} loadingLabel="Opening Google…" onClick={() => setProving("google")}>
                  {driveConnected ? "Reconnect" : "Connect Google Drive"}
                </Button>
              )}
              {driveConnected && googleReady && <Button size="sm" loading={testing === "google_drive"} loadingLabel="Testing…" onClick={() => void test("google_drive")}>Test upload</Button>}
              {driveConnected && disconnectButton("google_drive", "Google Drive")}
            </span>
          )}
          {driveConnected && disconnectQuestion("google_drive", "Google Drive")}
        </Strip>
      </StripList>
      {!canEdit && <p className="t-sm c-muted" style={{ margin: 0 }}>Only the workspace’s owner and admins change storage.</p>}
      <StepUpDialog
        open={proving !== null}
        onClose={() => setProving(null)}
        reason={proving === "google" ? "Sending backups to a Google Drive needs a Passkey or your 6-digit code." : "Changing where backups go needs a Passkey or your 6-digit code."}
        onVerify={verify}
      />
    </>
  );
}
