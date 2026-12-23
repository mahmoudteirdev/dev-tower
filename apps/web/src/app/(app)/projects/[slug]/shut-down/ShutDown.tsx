"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { RefreshWhileRunning } from "@/app/(app)/backups/BackupsClient";
import { StepUpDialog, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Badge, Button, Steps, Strip, StripList } from "@/components/ui";
import type { Choice, ShutdownItem } from "@/lib/shutdown";

export interface FinalRun {
  id: string;
  number: number;
  database: string;
  status: string;
  dump: string | null;
  error: string | null;
  drill: { status: string; rows: number | null; error: string | null } | null;
}

interface Props {
  slug: string;
  name: string;
  step: number;
  archived: string | null;
  scheduledFor: string | null;
  savingsCents: number;
  idle: string;
  items: (ShutdownItem & { choice: Choice })[];
  databases: string[];
  finalRuns: FinalRun[];
  /** What to say while the final backup takes long; empty otherwise. */
  note: string;
  /** The separate backup server doesn't answer. */
  serverSilent: boolean;
  canDrill: boolean;
  keepFor: string;
  keys: { key: string; keptWith: string | null; console: { name: string; url: string } | null }[];
  revoked: string[];
}

const STEPS = [
  { name: "Review", help: "Decide per resource" },
  { name: "Final backup", help: "Back up and restore-test" },
  { name: "Revoke keys", help: "Nothing left alive" },
  { name: "Delete", help: "Runs after 24 h" },
  { name: "Archive", help: "Keep the history" },
];
const LABEL: Record<Choice, string> = { DELETE: "Delete", KEEP: "Keep", ARCHIVE: "Archive" };
const KEEP_FOR = ["1 year", "3 years", "Forever"];

export function ShutDown(props: Props) {
  const { slug, name, step, archived, scheduledFor, items, finalRuns, keys } = props;
  const router = useRouter();
  const [choices, setChoices] = useState<Record<string, Choice>>(Object.fromEntries(items.map((i) => [i.id, i.choice])));
  const [keepFor, setKeepFor] = useState(props.keepFor);
  const [ticked, setTicked] = useState<string[]>(props.revoked);
  const [typed, setTyped] = useState("");
  const [verifying, setVerifying] = useState<null | "backup" | "schedule">(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const current = archived ? 5 : step;
  const running = finalRuns.some((r) => r.status === "RUNNING" || r.drill?.status === "RUNNING");
  const backupOk = finalRuns.length > 0 && finalRuns.every((r) => (r.status === "OK" || r.status === "PARTIAL") && r.drill?.status === "PASSED");
  const backupDone = props.databases.length === 0 || backupOk;
  const alive = keys.filter((k) => !k.keptWith && !ticked.includes(k.key));
  const dels = items.filter((i) => choices[i.id] !== "KEEP");
  const savings = `$${(props.savingsCents / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

  async function send(body: object, label: string, proof?: StepUpProof) {
    setBusy(label);
    setError("");
    const res = await fetch(`/api/projects/${slug}/shutdown`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(proof ? { ...body, stepUp: proof } : body),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string; lockedUntil?: string };
    setBusy("");
    if (!res.ok) {
      // Wrong code or lock: the step-up dialog shows it. Anything else shows on the page.
      if (proof && data.code !== "SHUTDOWN_REFUSED") return { error: data.error ?? "That didn't work.", lockedUntil: data.lockedUntil };
      setVerifying(null);
      setError(data.error ?? "That didn't work. Try again.");
      return;
    }
    setVerifying(null);
    router.refresh();
  }

  const back = (to: number) =>
    !scheduledFor && (
      <Button variant="ghost" loading={busy === "back"} onClick={() => send({ action: "back", step: to }, "back")}>
        Back
      </Button>
    );

  return (
    <>
      <RefreshWhileRunning running={running} />
      <div className="ui-col" style={{ gap: 4 }}>
        <Link href={archived ? "/projects" : `/projects/${slug}#overview`} className="t-sm">← {archived ? "Projects" : name}</Link>
        <h1 className="t-title">Shut down {name}</h1>
        <p className="t-body" style={{ margin: 0 }}>
          {archived ? <Badge tone="ok">Archived</Badge> : scheduledFor ? <Badge tone="warn">Deletes scheduled</Badge> : `${props.idle}.`}
          {props.savingsCents > 0 && <> Shutting it down saves about <b>{savings} a month</b>.</>}
        </p>
      </div>

      {error && <Alert tone="danger" title="That didn't work" body={error} />}

      <div className="dt-with-steps">
      <Steps
        label="Shut down steps"
        current={archived ? STEPS.length : current - 1}
        steps={STEPS.map((s, i) => ({ ...s, action: i + 1 < current || archived ? <Badge tone="ok">Done</Badge> : undefined }))}
      />

      <section className="ui-col" style={{ gap: 16, minWidth: 0 }}>
        {current === 1 && (
          <>
            <h2 className="t-heading">What {name} uses</h2>
            <p className="t-sm c-muted" style={{ margin: 0 }}>Pick what happens to each piece. Anything shared with another project is kept, always.</p>
            {items.length === 0 && <span className="t-body c-muted">The scan found no hosting, databases or repo for this project.</span>}
            <StripList label="Resources" columns="minmax(0, 1fr) auto" narrow="minmax(0, 1fr)">
              {items.map((i) => (
                <Strip key={i.id}>
                  <span className="ui-col" style={{ gap: 2 }}>
                    <span className="strip-name">{i.name} <span className="t-sm c-muted" style={{ fontWeight: 400 }}>{i.kind}</span></span>
                    <span className={i.shared ? "t-sm c-warn" : "t-sm c-muted"}>{i.note}</span>
                  </span>
                  <div className="ui-row" role="radiogroup" aria-label={i.name} style={{ gap: 4 }}>
                    {i.options.map((o) => (
                      <button
                        key={o}
                        type="button"
                        role="radio"
                        aria-checked={choices[i.id] === o}
                        disabled={!!i.shared}
                        className={choices[i.id] === o ? `ui-chip is-on${o === "DELETE" ? " c-danger" : ""}` : "ui-chip"}
                        onClick={() => setChoices({ ...choices, [i.id]: o })}
                      >
                        {LABEL[o]}
                      </button>
                    ))}
                  </div>
                </Strip>
              ))}
            </StripList>
            <div className="ui-row">
              <Button variant="primary" loading={busy === "review"} onClick={() => send({ action: "review", choices }, "review")}>Continue</Button>
              <span className="t-sm c-muted">{dels.length} to delete or archive, {items.length - dels.length} kept</span>
            </div>
          </>
        )}

        {current === 2 && (
          <>
            <h2 className="t-heading">One last backup, restored to prove it works</h2>
            {props.databases.length === 0 ? (
              <p className="t-sm c-muted" style={{ margin: 0 }}>No Postgres database is linked to {name}, so there&apos;s nothing to back up.</p>
            ) : finalRuns.length === 0 ? (
              <p className="t-sm" style={{ margin: 0 }}>Dumps {props.databases.join(", ")}, encrypts it, then restores it into a scratch database and compares row counts.</p>
            ) : (
              <div className="ui-col" style={{ gap: 8 }} aria-live="polite">
                {finalRuns.map((r) => (
                  <div key={r.id} className="ui-col" style={{ gap: 6 }}>
                    <Row done={r.status === "OK" || r.status === "PARTIAL"} failed={r.status === "FAILED"} what={`Dump ${r.database} (backup #${r.number})`} meta={r.status === "RUNNING" ? "running…" : r.status === "FAILED" ? r.error ?? "failed" : r.dump ?? ""} />
                    <Row
                      done={r.drill?.status === "PASSED"}
                      failed={r.drill?.status === "FAILED"}
                      what="Restore into a scratch database and compare row counts"
                      meta={!r.drill ? (r.status === "RUNNING" ? "waiting" : props.canDrill ? "didn't start" : "no scratch database set") : r.drill.status === "RUNNING" ? "running…" : r.drill.status === "PASSED" ? `${r.drill.rows?.toLocaleString("en-US")} rows match` : r.drill.error ?? "failed"}
                    />
                  </div>
                ))}
                {props.note && <span className="t-sm c-muted">{props.note}</span>}
                {backupOk && <span className="ui-sr-only">Final backup finished. Row counts match.</span>}
              </div>
            )}
            {props.serverSilent && props.databases.length > 0 ? (
              <Alert tone="warn" title="The backup server isn't answering" body="The final backup can't start until it's back. Try again in a few minutes." />
            ) : !props.canDrill && props.databases.length > 0 && (
              <Alert tone="warn" title="Restore tests need a scratch database" body="Set BACKUP_DRILL_DATABASE_URL on the server. Without it the final backup can't be proven, so shutting down can't continue." />
            )}
            {props.databases.length > 0 && (
              <div className="dt-field">
                <span className="t-sub" id="keep-l">Keep the final backup for</span>
                <div className="ui-row" role="radiogroup" aria-labelledby="keep-l" style={{ gap: 6 }}>
                  {KEEP_FOR.map((k) => (
                    <button key={k} type="button" role="radio" aria-checked={keepFor === k} className={keepFor === k ? "ui-chip is-on" : "ui-chip"} onClick={() => setKeepFor(k)} disabled={running || backupOk}>
                      {k}
                    </button>
                  ))}
                </div>
                <span className="dt-field-help">Stored where your backups go. The Recovery Kit opens it, even without Dev Tower.</span>
              </div>
            )}
            <div className="ui-row">
              {back(1)}
              {backupDone ? (
                <Button variant="primary" loading={busy === "done"} onClick={() => send(props.databases.length ? { action: "backup-done" } : { action: "backup", keepFor }, "done")}>Continue</Button>
              ) : (
                <Button variant="lock" disabled={running || !props.canDrill} loading={running} loadingLabel="Backing up…" onClick={() => setVerifying("backup")}>
                  {finalRuns.length ? "Verify and run it again" : "Verify and run final backup"}
                </Button>
              )}
            </div>
          </>
        )}

        {current === 3 && (
          <>
            <h2 className="t-heading">Leave no key alive</h2>
            <p className="t-sm c-muted" style={{ margin: 0 }}>Provider keys must be revoked on the provider&apos;s site; tick each one when it&apos;s done.</p>
            {keys.length === 0 && <span className="t-body c-muted">No secrets are stored for {name}.</span>}
            <StripList label="Keys to revoke" columns="minmax(0, 1fr) auto" narrow="minmax(0, 1fr)">
              {keys.map((k) => (
                <Strip key={k.key}>
                <label className="ui-row" style={{ gap: 10 }}>
                  <input
                    type="checkbox"
                    checked={!k.keptWith && ticked.includes(k.key)}
                    disabled={!!k.keptWith}
                    onChange={() => setTicked(ticked.includes(k.key) ? ticked.filter((x) => x !== k.key) : [...ticked, k.key])}
                  />
                  <span className="t-code" style={{ overflowWrap: "anywhere" }}>{k.key}</span>
                </label>
                {!k.keptWith && k.console ? (
                  <a className="t-sm" href={k.console.url} target="_blank" rel="noreferrer">Open {k.console.name}</a>
                ) : (
                  <span className="t-sm c-muted">{k.keptWith ? `Kept with ${k.keptWith}` : "Where it was issued"}</span>
                )}
                </Strip>
              ))}
            </StripList>
            <div className="ui-row">
              {back(2)}
              <Button variant="primary" disabled={alive.length > 0} loading={busy === "keys"} onClick={() => send({ action: "keys", revoked: ticked }, "keys")}>Continue</Button>
              <span className="t-sm c-muted">{alive.length ? `${alive.length} still alive` : "All keys revoked"}</span>
            </div>
          </>
        )}

        {current === 4 && (
          <>
            <h2 className="t-heading">Delete at the providers</h2>
            {dels.length === 0 && <p className="t-body" style={{ margin: 0 }}>Nothing to delete at a provider: everything is kept.</p>}
            <StripList label="To delete at the providers" columns="minmax(0, 1fr) auto">
              {dels.map((i) => (
                <Strip key={i.id}>
                  <span className="strip-name">{i.name} <span className="t-sm c-muted" style={{ fontWeight: 400 }}>{LABEL[choices[i.id]!]} this {i.kind}</span></span>
                  {i.console && <a className="t-sm" href={i.console.url} target="_blank" rel="noreferrer">Open {i.console.name}</a>}
                </Strip>
              ))}
            </StripList>
            {scheduledFor ? (
              <>
                <Alert
                  tone="warn"
                  title={`Archiving runs ${scheduledFor}`}
                  body={`Then Dev Tower erases ${name}'s stored secrets and archives it. Do the provider deletes above once you're sure. Cancel any time until then.`}
                  action={<Button size="sm" loading={busy === "cancel"} onClick={() => { setTyped(""); void send({ action: "cancel" }, "cancel"); }}>Cancel</Button>}
                />
                <p className="ui-sr-only" aria-live="polite">Deletion scheduled for {scheduledFor}. You can cancel until then.</p>
              </>
            ) : (
              <>
                <span className="t-sm c-muted">
                  Dev Tower archives the project 24 hours after you schedule it, so you can still change your mind. Kept items stay exactly as they are.
                </span>
                <div className="dt-field" style={{ maxWidth: 420 }}>
                  <label htmlFor="sun-name">Type <code className="dt-code">{name}</code> to confirm</label>
                  <input id="sun-name" className="dt-input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
                </div>
                <div className="ui-row">
                  {back(3)}
                  <Button variant="danger" disabled={typed.trim() !== name} onClick={() => setVerifying("schedule")}>Verify and schedule deletes</Button>
                </div>
              </>
            )}
          </>
        )}

        {current === 5 && (
          <>
            <Alert
              tone="ok"
              title={`${name} is archived`}
              body={`Archived ${archived}. Its stored secrets were erased; ${finalRuns.length ? `the final backup is kept for ${props.keepFor} and the Recovery Kit still opens it.` : "it had no database, so there was no final backup."}`}
            />
            <div className="dt-report-print ui-col" style={{ gap: 12 }}>
              <h2 className="t-heading">Shutdown report for {name}</h2>
              <span className="t-sm">Archived {archived}</span>
              <table className="ui-table">
                <tbody>
                  {items.map((i) => (
                    <tr key={i.id}>
                      <td className="t-code">{i.name}</td>
                      <td className="t-sm">{i.kind}</td>
                      <td>{LABEL[i.choice]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {finalRuns.map((r) => (
                <span key={r.id} className="t-sm">
                  Final backup #{r.number} of {r.database}: {r.dump}, restore-tested, {r.drill?.rows?.toLocaleString("en-US")} rows matched, kept for {props.keepFor}
                </span>
              ))}
              <span className="t-sm">Keys revoked at providers: {props.revoked.length ? props.revoked.join(", ") : "none"}</span>
            </div>
            <div className="ui-row">
              <Button onClick={() => window.print()}>Print or save as PDF</Button>
              {finalRuns[0] && <Link className="dt-btn" href={`/backups/runs/${finalRuns[0].id}`}>Open the final backup</Link>}
            </div>
          </>
        )}
      </section>
      </div>

      <StepUpDialog
        open={verifying !== null}
        onClose={() => setVerifying(null)}
        reason={verifying === "backup" ? `Backing up and restore-testing ${name}` : `Scheduling ${name} to shut down`}
        onVerify={(proof) =>
          verifying === "backup" ? send({ action: "backup", keepFor }, "backup", proof) : send({ action: "schedule", confirm: typed }, "schedule", proof)
        }
      />
    </>
  );
}

function Row({ done, failed, what, meta }: { done: boolean; failed: boolean; what: string; meta: string }) {
  return (
    <div className="ui-row" style={{ gap: 10 }}>
      <span className={done ? "c-ok" : failed ? "c-danger" : "c-subtle"} aria-hidden>{done ? "✓" : failed ? "✕" : "○"}</span>
      <span className="t-sm" style={{ flex: 1 }}>{what}<span className="ui-sr-only">{done ? ": done" : failed ? ": failed" : ""}</span></span>
      <span className="t-codesm c-muted">{meta}</span>
    </div>
  );
}
