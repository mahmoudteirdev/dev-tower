"use client";

import { useState } from "react";
import { StepUpDialog, stepUpRequest, type StepUpProof } from "@/components/StepUpDialog";
import { Button, Dialog } from "@/components/ui";

/** "Move…": pick another workspace, then step-up. Admins of both workspaces only. */
export function MoveProject({ projectId, name, targets }: { projectId: string; name: string; targets: { id: string; name: string }[] }) {
  const [phase, setPhase] = useState<"closed" | "pick" | "verify">("closed");
  const [to, setTo] = useState(targets[0]?.id ?? "");
  if (!targets.length) return null;
  const target = targets.find((t) => t.id === to);

  async function verify(proof: StepUpProof) {
    const res = await stepUpRequest<{ slug: string }>("/api/projects/move", { projectId, workspaceId: to }, proof);
    if ("error" in res) return res;
    setPhase("closed");
    // Same address, new workspace: a full load so the shell switches too.
    window.location.assign(new URL(`/projects/${res.data.slug}`, window.location.origin));
  }

  return (
    <>
      <Button variant="ghost" onClick={() => setPhase("pick")}>Move…</Button>
      <Dialog
        open={phase === "pick"}
        onClose={() => setPhase((p) => (p === "pick" ? "closed" : p))}
        tone="plain"
        title={`Move ${name}`}
        primary={{ label: "Verify and move", variant: "vault", disabled: !target }}
        onConfirm={() => setPhase("verify")}
      >
        <div className="ui-col" style={{ gap: 8 }}>
          <span className="t-sm c-muted" id="move-to">Move to</span>
          <div role="radiogroup" aria-labelledby="move-to" className="ui-col" style={{ gap: 6 }}>
            {targets.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={t.id === to}
                className="dt-btn"
                style={{ justifyContent: "flex-start", borderColor: t.id === to ? "var(--accent)" : undefined, background: t.id === to ? "var(--accent-soft)" : undefined }}
                onClick={() => setTo(t.id)}
              >
                {t.name}
              </button>
            ))}
          </div>
          <p className="t-sm c-muted" style={{ margin: 0 }}>
            Its vault, backups, history and costs move with it. Members of {target?.name ?? "that workspace"} will see it; members here won&apos;t.
          </p>
        </div>
      </Dialog>
      <StepUpDialog
        open={phase === "verify"}
        onClose={() => setPhase((p) => (p === "verify" ? "pick" : p))}
        reason={`Moving ${name} to ${target?.name}`}
        onVerify={verify}
      />
    </>
  );
}
