"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { StepUpDialog, stepUpRequest, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Badge, Button, Field, Panel } from "@/components/ui";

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
}

const BADGE: Record<State, { tone: "ok" | "danger" | "neutral"; label: string }> = {
  CONNECTED: { tone: "ok", label: "CONNECTED" },
  EXPIRED: { tone: "danger", label: "EXPIRED" },
  SERVER: { tone: "neutral", label: "SERVER’S SETUP" },
  NONE: { tone: "neutral", label: "NOT CONNECTED" },
};
const FORM_ERRORS = new Set(["TEST_FAILED", "BAD_REQUEST", "ALREADY_CONNECTED"]);
const EMPTY = { bucket: "", region: "", endpoint: "", accessKeyId: "", secretAccessKey: "" };

/** Web-Storage's two cards: the workspace's own S3 bucket and Google Drive. */
export function StorageCards({ hasKit, canEdit, own, server, googleReady, s3, drive }: { hasKit: boolean; canEdit: boolean; own: boolean; server: string[]; googleReady: boolean; s3: StorageCard; drive: StorageCard }) {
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

  function disconnectRow(kind: Kind, name: string) {
    return leaving === kind ? (
      <span className="ui-col" style={{ gap: 8 }}>
        <span className="t-sm">
          Disconnect {name}? Its files stay, but Dev Tower can’t restore them until you connect the same one again. {hasKit ? "Your Recovery Kit still opens the ones made after it." : "Without a Recovery Kit, nothing else can."}
          {(kind === "s3" ? drive : s3).state === "NONE" && ` New backups go ${server.length ? `to the server’s ${server.join(" and ")}` : "nowhere until you connect storage"}.`}
        </span>
        <span className="ui-row" style={{ gap: 8 }}>
          <Button size="sm" onClick={() => setLeaving(null)}>Keep</Button>
          <Button size="sm" variant="danger" onClick={() => void leave(kind)}>Disconnect</Button>
        </span>
      </span>
    ) : (
      <Button size="sm" variant="ghost" onClick={() => setLeaving(kind)}>Disconnect</Button>
    );
  }

  function serverNote(name: string): ReactNode {
    return <p className="t-sm c-muted" style={{ margin: 0 }}>Uses {name} set up by whoever runs this server.</p>;
  }

  const s3Connected = s3.state === "CONNECTED";
  const driveConnected = drive.state === "CONNECTED" || drive.state === "EXPIRED";
  return (
    <>
      {error && <Alert tone="danger" title={error} />}
      {!own && (
        <Alert
          tone="warn"
          title={server.length ? `Backups go to this server’s ${server.join(" and ")}` : "Backups have nowhere to go yet"}
          body={server.length ? "Whoever runs this server controls it. Connect your own and new backups go only there." : "Connect S3 or Google Drive below."}
        />
      )}
      <div className="ui-grid2">
        <Panel title={s3.endpoint ? "S3-compatible" : "AWS S3"} actions={<Badge tone={BADGE[s3.state].tone}>{BADGE[s3.state].label}</Badge>}>
          <div className="ui-col" style={{ gap: 16, padding: 16 }}>
            {s3Connected ? (
              <dl className="ui-dl">
                <dt>Bucket</dt><dd><code className="dt-code">{s3.bucket}</code></dd>
                <dt>Region</dt><dd><code className="dt-code">{s3.region}</code></dd>
                {s3.endpoint && <><dt>Endpoint</dt><dd><code className="dt-code">{s3.endpoint}</code></dd></>}
                <dt>Access key</dt><dd><code className="t-codesm">{s3.accessKey}</code></dd>
                <dt>Stored</dt><dd className="t-code">{s3.stored}</dd>
                <dt>Last test</dt><dd role="status">{lastTest(s3, "s3")}</dd>
              </dl>
            ) : s3.state === "SERVER" ? serverNote("an S3 bucket") : (
              <p className="t-sm c-muted" style={{ margin: 0 }}>Or a compatible service, such as Cloudflare R2.</p>
            )}

            {form ? (
              <form
                className="ui-col"
                style={{ gap: 12 }}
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
                  <Button type="submit" size="sm" variant="vault" disabled={!ready}>{form === "keys" ? "Verify and replace" : "Verify and connect"}</Button>
                  <Button size="sm" onClick={close}>Cancel</Button>
                </span>
              </form>
            ) : canEdit && (
              <div className="ui-row ui-wrap" style={{ gap: 8 }}>
                {s3Connected ? (
                  <>
                    <Button size="sm" loading={testing === "s3"} loadingLabel="Testing…" onClick={() => void test("s3")}>Test upload</Button>
                    <Button size="sm" onClick={() => setForm("keys")}>Replace keys</Button>
                    {disconnectRow("s3", "S3")}
                  </>
                ) : (
                  <Button size="sm" variant="primary" onClick={() => setForm("connect")}>Connect S3</Button>
                )}
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Google Drive" actions={<Badge tone={BADGE[drive.state].tone}>{BADGE[drive.state].label}</Badge>}>
          <div className="ui-col" style={{ gap: 16, padding: 16 }}>
            {driveConnected ? (
              <dl className="ui-dl">
                <dt>Account</dt><dd>{drive.email ?? "—"}</dd>
                <dt>Folder</dt><dd><code className="dt-code">Drive › Dev Tower Backups</code></dd>
                <dt>Stored</dt><dd className="t-code">{drive.stored}</dd>
                <dt>Last test</dt><dd role="status">{lastTest(drive, "google_drive")}</dd>
              </dl>
            ) : drive.state === "SERVER" ? serverNote("a Google Drive") : (
              <p className="t-sm c-muted" style={{ margin: 0 }}>
                {googleReady ? "Dev Tower only sees the files it creates." : "Not available on this server yet: whoever runs it has to add a Google Cloud client first."}
              </p>
            )}
            {canEdit && (googleReady || driveConnected) && (
              <div className="ui-row ui-wrap" style={{ gap: 8 }}>
                {googleReady && (
                  <Button size="sm" variant={drive.state === "CONNECTED" ? "default" : "primary"} loading={toGoogle} loadingLabel="Opening Google…" onClick={() => setProving("google")}>
                    {driveConnected ? "Reconnect" : "Connect Google Drive"}
                  </Button>
                )}
                {driveConnected && googleReady && <Button size="sm" loading={testing === "google_drive"} loadingLabel="Testing…" onClick={() => void test("google_drive")}>Test upload</Button>}
                {driveConnected && disconnectRow("google_drive", "Google Drive")}
              </div>
            )}
          </div>
        </Panel>
      </div>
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
