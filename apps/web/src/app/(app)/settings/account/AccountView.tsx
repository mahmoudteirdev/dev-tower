"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StepUpDialog, stepUpRequest, type StepUpFailure, type StepUpProof } from "@/components/StepUpDialog";
import { ThemePicker } from "@/components/ThemePicker";
import { Alert, Badge, Button, Field, Panel } from "@/components/ui";
import { formatBytes } from "@/lib/format";

const PARTS = [
  { id: "map", name: "Projects, hosting and database map", help: "JSON, with members, costs and history.", fixed: true },
  { id: "names", name: "Env key names per environment", help: "Which keys exist where. No values.", fixed: true },
  { id: "secrets", name: "Secret values", help: "Needs step-up. Only the projects in workspaces you own." },
  { id: "audit", name: "Audit log", help: "Your step-ups and MCP calls, as CSV." },
] as const;

export function AccountView({
  name,
  email,
  hasKit,
  phrase,
  clientWorkspaces,
  deleteAt,
}: {
  name: string;
  email: string;
  hasKit: boolean;
  phrase: string;
  clientWorkspaces: number;
  deleteAt: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [newName, setNewName] = useState(name);
  const [saving, setSaving] = useState(false);
  const [inc, setInc] = useState({ secrets: true, audit: true });
  const [ex, setEx] = useState<"idle" | "verify" | "busy" | { url: string; name: string; bytes: number }>("idle");
  const [typed, setTyped] = useState("");
  const [exported, setExported] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // The file lives only in this tab; free it when it's replaced or the page goes.
  const readyUrl = typeof ex === "object" ? ex.url : null;
  useEffect(() => () => { if (readyUrl) URL.revokeObjectURL(readyUrl); }, [readyUrl]);

  async function post(body: object) {
    setError(undefined);
    const res = await fetch("/api/account", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't work. Try again.");
    else router.refresh();
    return res.ok;
  }

  async function rename() {
    setSaving(true);
    await post({ action: "rename", name: newName.trim() });
    setSaving(false);
  }

  /** Fetches the sealed file and keeps it in memory for the Download link. */
  async function prepare(proof?: StepUpProof): Promise<StepUpFailure | void> {
    setError(undefined);
    if (!proof) setEx("busy");
    const res = await fetch("/api/account/export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...inc, stepUp: proof }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as StepUpFailure;
      if (proof) return { error: data.error ?? "That didn't work. Try again.", lockedUntil: data.lockedUntil };
      setError(data.error);
      setEx("idle");
      return;
    }
    const blob = await res.blob();
    setEx({ url: URL.createObjectURL(blob), name: res.headers.get("x-export-name") ?? "devtower-export.dtx", bytes: blob.size });
  }

  async function scheduleDelete(proof: StepUpProof) {
    const res = await stepUpRequest("/api/account", { action: "delete", confirm: typed }, proof);
    if ("error" in res) return res;
    setDeleting(false);
    setTyped("");
    setExported(false);
    router.refresh();
  }

  const canDelete = typed.trim().toLowerCase() === phrase && exported;

  return (
    <>
      {error && <Alert tone="danger" title={error} />}

      <Panel title="Account">
        <div className="ui-col" style={{ gap: 12, padding: 16, maxWidth: 480 }}>
          <Field label="Name" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={80} />
          <Field label="Email" value={email} readOnly help="Changing your email needs email delivery, which isn't connected yet." />
          <span>
            <Button size="sm" variant="primary" loading={saving} disabled={!newName.trim() || newName.trim() === name} onClick={rename}>Save name</Button>
          </span>
          <ThemePicker />
        </div>
      </Panel>

      <Panel title="Export your data" actions={<Badge tone={typeof ex === "object" ? "ok" : "plain"}>{typeof ex === "object" ? "READY" : "ANY PLAN"}</Badge>}>
        <div className="ui-col" style={{ gap: 12, padding: 16 }}>
          <p className="t-sm c-muted" style={{ margin: 0 }}>
            Take everything with you, any time, on any plan. The file is sealed with your Recovery Kit key, so it&apos;s safe in your Downloads folder.
          </p>
          {!hasKit ? (
            <Alert
              tone="vault"
              title="Create a Recovery Kit first"
              body="The export is sealed with your kit's key, so only your 24 words open it."
              action={<Link className="dt-btn dt-btn-sm" href="/backups/recovery-kit">Create kit</Link>}
            />
          ) : (
            <>
              <ul className="ui-col" style={{ gap: 8, margin: 0, padding: 0, listStyle: "none" }}>
                {PARTS.map((p) => {
                  const fixed = "fixed" in p;
                  const on = fixed || inc[p.id as "secrets" | "audit"];
                  return (
                    <li key={p.id}>
                      <label className="ui-row" style={{ gap: 10, alignItems: "flex-start" }}>
                        <input
                          type="checkbox"
                          checked={on}
                          disabled={fixed || ex === "busy"}
                          onChange={() => {
                            setInc((s) => ({ ...s, [p.id]: !s[p.id as "secrets" | "audit"] }));
                            setEx("idle");
                          }}
                          style={{ marginTop: 3 }}
                        />
                        <span className="ui-col" style={{ gap: 0 }}>
                          <span className="t-sm">{p.name}</span>
                          <span className="t-sm c-muted">{p.help}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {typeof ex === "object" ? (
                <Alert
                  tone="ok"
                  title={`${ex.name} is ready · ${formatBytes(ex.bytes)}`}
                  body={<>It&apos;s held in this tab only. Open it with your Recovery Kit words (<code className="dt-code">dt export open</code> comes with the CLI).</>}
                  action={<a className="dt-btn dt-btn-sm" href={ex.url} download={ex.name}>Download</a>}
                />
              ) : (
                <span className="ui-row" style={{ gap: 12 }}>
                  <Button
                    variant={inc.secrets ? "vault" : "primary"}
                    loading={ex === "busy"}
                    loadingLabel="Preparing…"
                    onClick={() => (inc.secrets ? setEx("verify") : prepare())}
                  >
                    {inc.secrets ? "Verify and prepare export" : "Prepare export"}
                  </Button>
                  <span className="t-sm c-muted">{inc.secrets ? "Includes secret values, so we ask for your Passkey first." : "No secret values, so no step-up needed."}</span>
                </span>
              )}
            </>
          )}
        </div>
      </Panel>

      <Panel title="Delete account" actions={<Badge tone={deleteAt ? "danger" : "plain"}>{deleteAt ? "SCHEDULED" : "7-DAY GRACE"}</Badge>}>
        <div className="ui-col" style={{ gap: 12, padding: 16 }}>
          {deleteAt ? (
            <Alert
              tone="danger"
              title={`Your account will be erased on ${deleteAt}`}
              body="Other devices were signed out and every token was revoked. Backups in your S3 and Drive are untouched."
              action={<Button size="sm" onClick={() => post({ action: "cancel-delete" })}>Cancel deletion and keep my account</Button>}
            />
          ) : (
            <>
              <div className="ui-col" style={{ gap: 6 }}>
                <span className="t-sub">What happens</span>
                <ul className="t-sm c-muted" style={{ margin: 0, paddingLeft: 18 }}>
                  <li>Right away: other browsers and phones sign out, MCP and CLI tokens stop working, backups pause.</li>
                  <li>For 7 days: nothing is erased. Sign in and cancel any time. Tokens stay revoked; mint new ones after.</li>
                  <li>
                    On day 7: your workspaces, vault, history and audit log are erased from Dev Tower
                    {clientWorkspaces > 0 && `, including your ${clientWorkspaces} client ${clientWorkspaces === 1 ? "workspace" : "workspaces"} for everyone in them`}.
                  </li>
                  <li>Your backup files stay in your S3 and Drive. We never delete your storage. Keep your Recovery Kit to open them.</li>
                </ul>
              </div>
              <Field label={`Type ${phrase} to continue`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
              <label className="ui-row t-sm" style={{ gap: 8 }}>
                <input type="checkbox" checked={exported} onChange={(e) => setExported(e.target.checked)} />
                I&apos;ve exported what I need, or I don&apos;t need it
              </label>
              <span>
                <Button variant="danger" disabled={!canDelete} onClick={() => setDeleting(true)}>Verify and schedule deletion</Button>
              </span>
            </>
          )}
        </div>
      </Panel>

      <StepUpDialog
        open={ex === "verify"}
        onClose={() => setEx((s) => (s === "verify" ? "idle" : s))}
        reason="Exporting your secret values"
        onVerify={prepare}
      />
      <StepUpDialog open={deleting} onClose={() => setDeleting(false)} reason="Deleting your account" onVerify={scheduleDelete} />
    </>
  );
}
