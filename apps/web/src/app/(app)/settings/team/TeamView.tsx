"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StepUpDialog, stepUpRequest, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Badge, Button, Dialog, Field, Panel, type BadgeTone } from "@/components/ui";

type Role = "OWNER" | "ADMIN" | "DEVELOPER" | "VIEWER";

export interface WorkspaceCard {
  id: string;
  name: string;
  meta: string;
  kind: string;
  selected: boolean;
}

export interface MemberRow {
  id: string;
  kind: "member" | "invite";
  name: string;
  email: string;
  role: Role;
  security: string;
  seen: string;
  pending: boolean;
}

const ROLE_NAMES: Record<Role, string> = { OWNER: "Owner", ADMIN: "Admin", DEVELOPER: "Developer", VIEWER: "Client viewer" };
const ROLE_TONE: Record<Role, BadgeTone> = { OWNER: "beacon", ADMIN: "vault", DEVELOPER: "neutral", VIEWER: "plain" };
const INVITE_ROLES: { id: Exclude<Role, "OWNER">; help: string }[] = [
  { id: "ADMIN", help: "Everything except billing and deleting the workspace." },
  { id: "DEVELOPER", help: "Works on projects. Reveals and restores need their own step-up." },
  { id: "VIEWER", help: "Sees status and proof reports. Never sees key names or values. No seat used." },
];

type Can = "yes" | "no" | "step-up";
const MATRIX: [string, Can[]][] = [
  ["See status, map and alerts", ["yes", "yes", "yes", "yes"]],
  ["See env key names", ["yes", "yes", "yes", "no"]],
  ["Reveal secret values", ["step-up", "step-up", "step-up", "no"]],
  ["Restore a backup", ["step-up", "step-up", "step-up", "no"]],
  ["Invite members", ["step-up", "step-up", "no", "no"]],
  ["Remove members", ["yes", "yes", "no", "no"]],
  ["Move or shut down projects", ["step-up", "step-up", "no", "no"]],
  ["Billing", ["yes", "no", "no", "no"]],
];

const initials = (s: string) =>
  s.replace(/\(you\)/, "").trim().split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export function TeamView({
  workspaces,
  current,
  members,
  canManage,
  seats,
  canCreateClient,
}: {
  workspaces: WorkspaceCard[];
  current: { name: string; readOnly: string | null };
  members: MemberRow[];
  canManage: boolean;
  seats: { used: number; total: number; ownerIsMe: boolean; ownerOnStudio: boolean };
  canCreateClient: boolean;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [announce, setAnnounce] = useState("");
  const [creating, setCreating] = useState(false);
  const [wsName, setWsName] = useState("");
  const [invite, setInvite] = useState<"closed" | "form" | "verify">("closed");
  const [email, setEmail] = useState("");
  const full = seats.used >= seats.total;
  const [role, setRole] = useState<Exclude<Role, "OWNER">>("DEVELOPER");

  async function call(url: string, init: RequestInit) {
    setError(undefined);
    const res = await fetch(url, { headers: { "content-type": "application/json" }, ...init });
    if (!res.ok) {
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't work. Try again.");
      return false;
    }
    router.refresh();
    return true;
  }

  const pick = (id: string) => call("/api/workspaces/current", { method: "POST", body: JSON.stringify({ workspaceId: id }) });

  async function create() {
    if (await call("/api/workspaces", { method: "POST", body: JSON.stringify({ name: wsName.trim() }) })) {
      setCreating(false);
      setWsName("");
    }
  }

  async function remove(m: MemberRow) {
    const url = m.kind === "invite" ? `/api/workspaces/invites?id=${m.id}` : `/api/workspaces/members?id=${m.id}`;
    if (await call(url, { method: "DELETE" })) {
      setConfirming(null);
      setAnnounce(m.kind === "invite" ? `Invite for ${m.name} cancelled.` : `${m.name} removed from ${current.name}.`);
    }
  }

  async function addSeat() {
    if (await call("/api/billing", { method: "POST", body: JSON.stringify({ action: "seat" }) })) setAnnounce("Seat added.");
  }

  function openInvite() {
    setEmail("");
    setRole(full ? "VIEWER" : "DEVELOPER");
    setInvite("form");
  }

  async function sendInvite(proof: StepUpProof) {
    const res = await stepUpRequest("/api/workspaces/invites", { email: email.trim(), role }, proof);
    if ("error" in res) return res;
    setInvite("closed");
    setAnnounce(`Invite sent to ${email.trim()}. No email provider yet: the link is in the dev server log.`);
    router.refresh();
  }

  return (
    <>
      {error && <Alert tone="danger" title={error} />}
      <div aria-live="polite">{announce && <Alert tone="ok" title={announce} />}</div>

      <Panel
        title="Workspaces"
        actions={
          canCreateClient ? (
            <Button size="sm" onClick={() => setCreating(true)}>New client workspace</Button>
          ) : (
            <Link className="dt-btn dt-btn-sm" href="/settings/billing" title="Client workspaces come with Studio">New client workspace · Studio</Link>
          )
        }
      >
        <div className="ui-row ui-wrap" style={{ gap: 12, padding: 16 }}>
          {workspaces.map((w) => (
            <button
              key={w.id}
              type="button"
              aria-pressed={w.selected}
              onClick={() => !w.selected && pick(w.id)}
              className="ui-row"
              style={{
                gap: 12,
                padding: "12px 14px",
                minWidth: 220,
                textAlign: "left",
                borderRadius: 8,
                border: `1px solid ${w.selected ? "var(--beacon)" : "var(--line)"}`,
                background: w.selected ? "var(--beacon-soft)" : "transparent",
                color: "inherit",
                cursor: w.selected ? "default" : "pointer",
              }}
            >
              <span className="ui-switcher-mark" aria-hidden>{w.name.charAt(0).toUpperCase()}</span>
              <span className="ui-col" style={{ gap: 2, flex: 1 }}>
                <span className="t-sub">{w.name}</span>
                <span className="t-sm c-muted">{w.meta}</span>
              </span>
              <Badge tone="plain">{w.kind}</Badge>
            </button>
          ))}
        </div>
        <p className="t-sm c-muted" style={{ margin: 0, padding: "0 16px 16px" }}>
          Picking a workspace shows its projects everywhere in Dev Tower. Moving a project between workspaces needs step-up.
        </p>
      </Panel>

      {current.readOnly && <Alert tone="warn" title="This workspace is read-only" body={current.readOnly} />}
      {/* A one-seat plan is always "full"; that's normal, not worth a warning. */}
      {canManage && full && seats.total > 1 && (
        <Alert
          tone="warn"
          title={`All ${seats.total} seats are in use`}
          body="Add a seat for $8 a month, or remove someone first. Client viewers don't use a seat."
          action={seats.ownerIsMe && seats.ownerOnStudio ? <Button size="sm" onClick={addSeat}>Add a seat</Button> : undefined}
        />
      )}

      <Panel
        title={`Members · ${current.name}`}
        actions={
          <span className="ui-row" style={{ gap: 12 }}>
            <span className="t-codesm c-muted">{seats.used} of {seats.total} {seats.total === 1 ? "seat" : "seats"}</span>
            {canManage && (
              <Button size="sm" variant={full ? "default" : "primary"} onClick={openInvite}>
                {full ? "Invite client viewer" : "Invite"}
              </Button>
            )}
          </span>
        }
      >
        <table className="ui-table">
          <thead>
            <tr>
              <th>Person</th>
              <th>Role</th>
              <th>Security</th>
              <th>Last active</th>
              <th><span className="ui-sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td>
                  <span className="ui-row" style={{ gap: 10 }}>
                    <span className="ui-avatar" aria-hidden>{initials(m.name)}</span>
                    <span className="ui-col" style={{ gap: 0 }}>
                      <span className="t-sub">{m.name}</span>
                      <span className="t-sm c-muted">{m.email}</span>
                    </span>
                  </span>
                </td>
                <td><Badge tone={ROLE_TONE[m.role]}>{ROLE_NAMES[m.role]}</Badge></td>
                <td className={m.pending ? "t-sm c-warn" : "t-sm c-muted"}>{m.security}</td>
                <td className="t-codesm c-muted">{m.seen}</td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  {canManage && m.role !== "OWNER" && (
                    confirming === m.id ? (
                      <span className="ui-row" style={{ justifyContent: "flex-end" }}>
                        <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>Keep</Button>
                        <Button size="sm" variant="danger" onClick={() => remove(m)}>{m.kind === "invite" ? "Cancel invite" : "Remove"}</Button>
                      </span>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => setConfirming(m.id)} aria-label={`${m.kind === "invite" ? "Cancel invite for" : "Remove"} ${m.name}`}>
                        {m.kind === "invite" ? "Cancel invite" : "Remove"}
                      </Button>
                    )
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="t-sm c-muted" style={{ margin: 0, padding: "12px 16px" }}>
          Removing someone signs them out of this workspace now. Nothing to verify: taking access away is always one click.
        </p>
      </Panel>

      <Panel title="What each role can do">
        <table className="ui-table">
          <thead>
            <tr>
              <th>Can</th>
              {(["OWNER", "ADMIN", "DEVELOPER", "VIEWER"] as Role[]).map((r) => <th key={r}>{ROLE_NAMES[r]}</th>)}
            </tr>
          </thead>
          <tbody>
            {MATRIX.map(([what, cells]) => (
              <tr key={what}>
                <td className="t-sm">{what}</td>
                {cells.map((c, i) => (
                  <td key={i} className={c === "yes" ? "t-sm c-ok" : c === "no" ? "t-sm c-subtle" : "t-codesm c-vault"}>
                    {c === "yes" ? <><span aria-hidden>✓</span><span className="ui-sr-only">Yes</span></> : c === "no" ? <><span aria-hidden>—</span><span className="ui-sr-only">No</span></> : <>step-up<span className="ui-sr-only">: yes, with step-up</span></>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="t-sm c-muted" style={{ margin: 0, padding: "12px 16px" }}>
          &ldquo;Step-up&rdquo; means that person proves it&apos;s them with their own Passkey or 2FA each time. Everyone needs both before they see anything.
        </p>
      </Panel>

      <Dialog
        open={creating}
        onClose={() => setCreating(false)}
        tone="plain"
        title="New client workspace"
        primary={{ label: "Create workspace", variant: "primary", disabled: !wsName.trim() }}
        onConfirm={create}
      >
        <Field label="Client or workspace name" value={wsName} onChange={(e) => setWsName(e.target.value)} maxLength={60} help="It gets its own projects, vault, backups and members." />
      </Dialog>

      <Dialog
        open={invite === "form"}
        onClose={() => setInvite((p) => (p === "form" ? "closed" : p))}
        title={`Invite to ${current.name}`}
        primary={{ label: "Verify and send invite", variant: "vault", disabled: !validEmail(email) }}
        onConfirm={() => setInvite("verify")}
      >
        <div className="ui-col" style={{ gap: 12 }}>
          <Field label="Email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          <span className="t-sm c-muted" id="invite-role">Role</span>
          <div role="radiogroup" aria-labelledby="invite-role" className="ui-row ui-wrap" style={{ gap: 6 }}>
            {INVITE_ROLES.map((r) => {
              const blocked = full && r.id !== "VIEWER";
              return (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={role === r.id}
                  disabled={blocked}
                  title={blocked ? "No seat free" : undefined}
                  className="dt-btn dt-btn-sm"
                  style={role === r.id ? { borderColor: "var(--beacon)", background: "var(--beacon-soft)" } : undefined}
                  onClick={() => setRole(r.id)}
                >
                  {ROLE_NAMES[r.id]}
                </button>
              );
            })}
          </div>
          <p className="t-sm c-muted" style={{ margin: 0 }}>{INVITE_ROLES.find((r) => r.id === role)!.help}</p>
          <p className="t-sm c-muted" style={{ margin: 0 }}>
            They set up a Passkey and 2FA before they can open anything. Adding access asks for your step-up. The invite link works for 7 days.
          </p>
        </div>
      </Dialog>
      <StepUpDialog
        open={invite === "verify"}
        onClose={() => setInvite((p) => (p === "verify" ? "form" : p))}
        reason={`Inviting ${email.trim()} to ${current.name}`}
        onVerify={sendInvite}
      />
    </>
  );
}
