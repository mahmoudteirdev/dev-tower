"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StepUpDialog, stepUpRequest, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Button, Dialog, Field, Pager, Strip, StripList, usePages } from "@/components/ui";

type Role = "OWNER" | "ADMIN" | "DEVELOPER" | "VIEWER";

export interface WorkspaceCard {
  id: string;
  name: string;
  meta: string;
  role: string;
  selected: boolean;
}

export interface MemberRow {
  id: string;
  kind: "member" | "invite";
  name: string;
  email: string;
  role: Role;
  seen: string;
  pending: boolean;
}

const ROLE_NAMES: Record<Role, string> = { OWNER: "Owner", ADMIN: "Admin", DEVELOPER: "Developer", VIEWER: "Client viewer" };
const INVITE_ROLES: { id: Exclude<Role, "OWNER">; help: string }[] = [
  { id: "ADMIN", help: "Everything except billing and deleting the workspace." },
  { id: "DEVELOPER", help: "Works on projects. Verifies before each reveal or restore." },
  { id: "VIEWER", help: "Sees status and proof reports. Never sees key names or values. No seat used." },
];

const ROLES: Role[] = ["OWNER", "ADMIN", "DEVELOPER", "VIEWER"];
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

const CAN: Record<Can, { className?: string; label: string }> = {
  yes: { label: "Yes" },
  "step-up": { label: "Verifies first" },
  no: { className: "c-muted", label: "No" },
};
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
  const people = usePages(members);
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
    const res = await stepUpRequest<{ logged: boolean }>("/api/workspaces/invites", { email: email.trim(), role }, proof);
    if ("error" in res) return res;
    setInvite("closed");
    setAnnounce(res.data.logged ? `${email.trim()} is invited. Development: no email is sent; the link is in the dev server log.` : `Invite sent to ${email.trim()}.`);
    router.refresh();
  }

  return (
    <>
      {error && <Alert tone="danger" title={error} />}
      <div aria-live="polite" style={{ display: "contents" }}>{announce && <Alert tone="ok" title={announce} />}</div>

      {current.readOnly && <Alert tone="warn" title="This workspace is read-only" body={current.readOnly} />}

      <section className="ui-col" style={{ gap: 12 }}>
        <div className="ui-row ui-wrap" style={{ gap: "8px 16px" }}>
          <h2 className="t-heading">Members</h2>
          <span className="c-muted" style={{ marginRight: "auto" }}>{seats.used} of {seats.total} {seats.total === 1 ? "seat" : "seats"} used</span>
          {canManage && full && seats.ownerIsMe && seats.ownerOnStudio && <Button size="sm" onClick={addSeat}>Add a seat for $8 a month</Button>}
          {canManage && (
            <Button size="sm" variant="primary" onClick={openInvite}>
              {full ? "Invite client viewer" : "Invite"}
            </Button>
          )}
        </div>
        {/* A one-seat plan is always "full"; that's normal, not worth a warning. */}
        {canManage && full && seats.total > 1 && (
          <p className="c-warn" style={{ margin: 0 }}>Every seat is taken. {seats.ownerOnStudio ? "Add one or remove" : "Remove"} someone to invite an admin or developer. Client viewers don&apos;t use a seat.</p>
        )}
        <div className="ui-scroll">
          <table className="ui-table is-strips" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader">Person</th>
                <th role="columnheader">Role</th>
                <th role="columnheader">Last active</th>
                <th role="columnheader"><span className="ui-sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {people.rows.map((m) => (
                <tr role="row" key={m.id}>
                  <td role="cell">
                    <span className="ui-col" style={{ gap: 0, overflowWrap: "anywhere" }}>
                      <span className="strip-name">{m.name}</span>
                      <span className="t-sm c-muted">{m.email}</span>
                    </span>
                  </td>
                  <td role="cell" data-label="Role">{ROLE_NAMES[m.role]}</td>
                  {confirming === m.id ? (
                    <td role="cell">{m.kind === "invite" ? "The link stops working." : "They lose this workspace now."}</td>
                  ) : (
                    <td role="cell" className={m.pending ? "c-warn" : undefined} data-label={m.pending ? "Invite" : "Last active"}>{m.seen}</td>
                  )}
                  <td role="cell">
                    {canManage && m.role !== "OWNER" && (
                      <span className="ui-row ui-wrap ui-cell-end">
                        {confirming === m.id ? (
                          <>
                            <Button size="sm" onClick={() => setConfirming(null)}>Keep</Button>
                            <Button size="sm" variant="danger" onClick={() => remove(m)}>{m.kind === "invite" ? "Cancel invite" : "Remove"}</Button>
                          </>
                        ) : (
                          <Button size="sm" variant="ghost" onClick={() => setConfirming(m.id)} aria-label={`${m.kind === "invite" ? "Cancel invite for" : "Remove"} ${m.name}`}>
                            {m.kind === "invite" ? "Cancel invite" : "Remove"}
                          </Button>
                        )}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager {...people.pager} label="People" />
      </section>

      <section className="ui-col" style={{ gap: 12 }}>
        <div className="ui-row ui-wrap" style={{ justifyContent: "space-between" }}>
          <h2 className="t-heading">Your workspaces</h2>
          {canCreateClient ? (
            <Button size="sm" onClick={() => setCreating(true)}>New client workspace</Button>
          ) : (
            <Link className="dt-btn dt-btn-sm" href="/settings/billing">Client workspaces need Studio</Link>
          )}
        </div>
        <p style={{ margin: 0 }}>Each keeps its own projects, vault and backups. Members see only the workspaces you add them to.</p>
        <StripList label="Your workspaces" columns="minmax(0, 1fr) minmax(0, 1fr) 120px 120px" narrow="minmax(0, 1fr) auto">
          {workspaces.map((w) => (
            <Strip key={w.id}>
              <span className="strip-name">{w.name}</span>
              <span>{w.meta}</span>
              <span>{w.role}</span>
              <span className="strip-end">
                {w.selected ? <span className="c-ok">Open now</span> : <Button size="sm" onClick={() => pick(w.id)} aria-label={`Open ${w.name}`}>Open</Button>}
              </span>
            </Strip>
          ))}
        </StripList>
      </section>

      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">What each role can do</h2>
        <div className="ui-scroll">
          <table className="ui-table is-strips" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader"><span className="ui-sr-only">Action</span></th>
                {ROLES.map((r) => <th role="columnheader" key={r}>{ROLE_NAMES[r]}</th>)}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {MATRIX.map(([what, cells]) => (
                <tr role="row" key={what}>
                  <th role="rowheader" scope="row">{what}</th>
                  {cells.map((c, i) => (
                    <td role="cell" key={ROLES[i]} className={CAN[c].className} data-label={ROLE_NAMES[ROLES[i]!]}>{CAN[c].label}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="t-sm c-muted" style={{ margin: 0 }}>
          &ldquo;Verifies first&rdquo; means they prove it&apos;s them with their own Passkey or 6-digit code each time.
        </p>
      </section>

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
        primary={{ label: "Verify and send invite", variant: "lock", disabled: !validEmail(email) }}
        onConfirm={() => setInvite("verify")}
      >
        <div className="ui-col" style={{ gap: 12 }}>
          <Field label="Email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          <span className="t-label" id="invite-role">Role</span>
          <div role="radiogroup" aria-labelledby="invite-role" className="ui-col" style={{ gap: 4 }}>
            {INVITE_ROLES.map((r) => {
              const blocked = full && r.id !== "VIEWER";
              return (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={role === r.id}
                  disabled={blocked}
                  className={role === r.id ? "ui-option is-on" : "ui-option"}
                  onClick={() => setRole(r.id)}
                >
                  <span className="t-sub">{ROLE_NAMES[r.id]}</span>
                  <span className="t-sm c-muted">{blocked ? "No seat free." : r.help}</span>
                </button>
              );
            })}
          </div>
          <p className="t-sm c-muted" style={{ margin: 0 }}>
            They set up a Passkey and 2FA before they can open anything. The invite link works for 7 days.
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
