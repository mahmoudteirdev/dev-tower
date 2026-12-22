"use client";

import { useState } from "react";
import { StepUpDialog, stepUpRequest, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Button } from "@/components/ui";

type State = "pending" | "approved" | "denied";

export function CliApprove({ code, device, where, initial }: { code: string; device: string; where: string; initial: State }) {
  const [state, setState] = useState<State>(initial);
  const [verify, setVerify] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function approve(proof: StepUpProof) {
    const res = await stepUpRequest("/api/cli/approve", { code, decision: "approve" }, proof);
    if ("error" in res) return res;
    setVerify(false);
    setState("approved");
  }

  async function deny() {
    setBusy(true);
    setError(undefined);
    const res = await fetch("/api/cli/approve", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, decision: "deny" }) });
    setBusy(false);
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't work. Try again.");
    setState("denied");
  }

  if (state === "approved") {
    return (
      <div className="ui-narrow" role="status">
        <h1 className="t-title">The CLI is signed in</h1>
        <p>Return to your terminal. To sign it out later, run <code className="dt-code">dt logout</code> there.</p>
      </div>
    );
  }
  if (state === "denied") {
    return (
      <div className="ui-narrow" role="status">
        <h1 className="t-title">Request denied</h1>
        <p>
          Nothing was granted. If you didn&apos;t run <code className="dt-code">dt login</code>, someone may know your email: keep your Passkey and 2FA to yourself.
        </p>
      </div>
    );
  }

  return (
    <div className="ui-narrow">
      <h1 className="t-title">Sign in the CLI?</h1>
      <p>
        A terminal asked to sign in as you. Approve only if you just ran <code className="dt-code">dt login</code>.
      </p>
      <div className="ui-card ui-col" style={{ gap: 16 }}>
        <div className="ui-col" style={{ gap: 0 }}>
          <span className="t-label">Code in your terminal</span>
          <span className="t-codesm" style={{ fontSize: 32, lineHeight: "40px", fontWeight: 600 }}>{code}</span>
        </div>
        <dl className="ui-dl t-body" style={{ gridTemplateColumns: "72px minmax(0, 1fr)" }}>
          <dt>Device</dt>
          <dd>{device}</dd>
          <dt>Location</dt>
          <dd>{where}</dd>
          <dt>Access</dt>
          <dd>Scan, env diff, backups. Env values need your Passkey or 6-digit code each time.</dd>
        </dl>
      </div>
      {error && <Alert tone="danger" title={error} />}
      <span className="ui-row" style={{ gap: 8 }}>
        <Button variant="vault" onClick={() => setVerify(true)}>Verify and approve</Button>
        <Button variant="ghost" loading={busy} loadingLabel="Denying…" onClick={deny}>Deny</Button>
      </span>
      <StepUpDialog open={verify} onClose={() => setVerify(false)} reason={`Approving the CLI on ${device}`} onVerify={approve} />
    </div>
  );
}
