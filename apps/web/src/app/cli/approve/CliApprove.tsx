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
    return <Alert tone="ok" title="CLI signed in" body={<>Return to your terminal. To sign it out later, run <code className="dt-code">dt logout</code> there.</>} />;
  }
  if (state === "denied") {
    return (
      <Alert
        tone="danger"
        title="Request denied"
        body="Nothing was granted. If you didn't run dt login, someone may know your email: keep your Passkey and 2FA to yourself."
      />
    );
  }

  return (
    <>
      <p className="t-sm" style={{ margin: 0 }}>
        A terminal asked to sign in as you. Approve only if you just ran <code className="dt-code">dt login</code>.
      </p>
      <div className="ui-col" style={{ gap: 4 }}>
        <span className="t-label">Code in your terminal</span>
        <span className="t-codesm" style={{ fontSize: 28, letterSpacing: "0.12em", fontWeight: 600 }}>{code}</span>
      </div>
      <dl className="ui-col" style={{ gap: 10, margin: 0 }}>
        <Row label="Device" value={device} />
        <Row label="Location" value={where} />
        <Row label="Access" value="Scan, env diff, backups. Env values need step-up each time." />
      </dl>
      {error && <Alert tone="danger" title={error} />}
      <span className="ui-row" style={{ gap: 8, justifyContent: "flex-end" }}>
        <Button variant="ghost" loading={busy} loadingLabel="Denying…" onClick={deny}>Deny</Button>
        <Button variant="vault" onClick={() => setVerify(true)}>Verify and approve</Button>
      </span>
      <StepUpDialog open={verify} onClose={() => setVerify(false)} reason={`Approving the CLI on ${device}`} onVerify={approve} />
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="ui-row" style={{ gap: 12, alignItems: "baseline" }}>
      <dt className="t-sm c-muted" style={{ width: 72, flexShrink: 0 }}>{label}</dt>
      <dd className="t-sm" style={{ margin: 0 }}>{value}</dd>
    </div>
  );
}
