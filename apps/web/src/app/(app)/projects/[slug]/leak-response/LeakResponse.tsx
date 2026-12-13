"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StepUpDialog, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Badge, Button, Dialog, Steps } from "@/components/ui";

export interface LeakKeyRow {
  key: string;
  state: "TODO" | "ROTATED" | "UPDATED" | "DEAD" | "SKIPPED";
  console: { name: string; url: string } | null;
  envs: string[];
  /** Environments grouped by shared value: one new value per group. */
  groups: string[][];
  check: string | null;
}

interface Props {
  slug: string;
  name: string;
  flagged: boolean;
  repo: string | null;
  scanned: string;
  opened: string;
  resolved: string | null;
  keys: LeakKeyRow[];
}

const STEPS = [
  { name: "Find exposure", help: "Which secrets could be out" },
  { name: "Rotate", help: "New key at each provider" },
  { name: "Update", help: "All environments, with step-up" },
  { name: "Verify", help: "New ≠ leaked, old is dead" },
  { name: "Clean up", help: "Ignore .env files, optional purge" },
];

export function LeakResponse({ slug, name, flagged, repo, scanned, opened, resolved, keys }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [announce, setAnnounce] = useState("");
  const [pasting, setPasting] = useState<LeakKeyRow | null>(null);
  const [ignored, setIgnored] = useState(false);

  const settled = keys.filter((k) => k.state === "DEAD" || k.state === "SKIPPED").length;
  const allDone = settled === keys.length;
  const stage = resolved ? 5 : allDone ? 4 : keys.some((k) => k.state !== "TODO" && k.state !== "SKIPPED") ? 2 : 1;

  async function act(body: object, label: string) {
    setBusy(label);
    setError("");
    const res = await fetch(`/api/projects/${slug}/leak`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; check?: string; state?: string };
    setBusy(null);
    if (!res.ok) return setError(data.error ?? "That didn't work. Try again.");
    if ("key" in body && data.check) setAnnounce(`${(body as { key: string }).key}: ${data.check}.`);
    router.refresh();
  }

  return (
    <>
      <div className="ui-col" style={{ gap: 4 }}>
        <Link href={`/projects/${slug}#env`} className="t-sm">← {name}</Link>
        <div className="ui-row ui-wrap">
          <h1 className="t-title">Leak response</h1>
          <Badge tone={resolved ? "ok" : "danger"}>{resolved ? "RESOLVED" : "ACTIVE LEAK"}</Badge>
          <code className="dt-code">{name}</code>
        </div>
        <p className="t-body c-muted" style={{ maxWidth: 780, margin: 0 }}>
          Adding <code className="dt-code">.env</code> files to <code className="dt-code">.gitignore</code> stops the next leak, not this one.
          If a key reached Git history, treat it as public: rotate it, then prove the old one is dead.
        </p>
      </div>

      <p className="ui-sr-only" aria-live="polite">{announce}</p>
      {error && <Alert tone="danger" title="That didn't work" body={error} />}

      <div className="dt-leak-grid">
        <Steps steps={STEPS} current={stage} label="Leak response steps" />

        <div className="ui-col" style={{ gap: 16 }}>
          <section className="dt-panel">
            <div className="dt-panel-head">
              <span className="t-codesm c-beacon">1</span>
              <h2 className="dt-panel-title">Where it went</h2>
              <Badge tone={flagged ? "danger" : "plain"}>{flagged ? "FLAGGED BY SCAN" : "STARTED BY YOU"}</Badge>
            </div>
            <div className="ui-col" style={{ padding: 16, gap: 12 }}>
              <div className="ui-row ui-wrap" style={{ gap: 24 }}>
                <div className="ui-col" style={{ gap: 2 }}>
                  <span className="t-label c-muted">Found</span>
                  <span className="t-sub">{flagged ? ".env files aren't covered by .gitignore" : `Opened ${opened}`}</span>
                </div>
                <div className="ui-col" style={{ gap: 2 }}>
                  <span className="t-label c-muted">Remote</span>
                  <span className="t-sub">{repo ?? "Unknown"}</span>
                </div>
                <div className="ui-col" style={{ gap: 2 }}>
                  <span className="t-label c-muted">Last scan</span>
                  <span className="t-sub">{scanned}</span>
                </div>
              </div>
              <span className="t-sm c-muted">
                Dev Tower can&apos;t read Git history from the web, so every secret in this project counts as exposed. Mark a key
                &quot;Not in history&quot; only if you&apos;re sure it was never committed. A private repo still counts: anyone with access,
                any CI log and any fork has it.
              </span>
            </div>
          </section>

          <section className="dt-panel">
            <div className="dt-panel-head">
              <span className="t-codesm c-beacon">2–4</span>
              <h2 className="dt-panel-title">Rotate, update, verify</h2>
              <span className="t-sm c-muted">{settled} of {keys.length} keys safe</span>
            </div>
            {keys.length === 0 && (
              <p className="t-sm c-muted" style={{ margin: 0, padding: 16 }}>
                No secrets are stored for this project, so there&apos;s nothing to rotate. Clean up below.
              </p>
            )}
            {keys.map((k) => (
              <div key={k.key} className="dt-leak-key">
                <div className="ui-col" style={{ gap: 2, minWidth: 0 }}>
                  <code className="t-code ui-truncate" title={k.key}>{k.key}</code>
                  <span className="t-sm c-muted">{k.console?.name ?? "Provider unknown"}</span>
                </div>

                <div className="ui-col" style={{ gap: 4 }}>
                  <span className="t-label c-muted">Rotate</span>
                  {k.state === "SKIPPED" ? (
                    <span className="ui-row">
                      <Badge tone="plain">NOT IN HISTORY</Badge>
                      {!resolved && <Button size="sm" variant="ghost" loading={busy === `skip-${k.key}`} onClick={() => act({ action: "skip", key: k.key, skip: false }, `skip-${k.key}`)}>Undo</Button>}
                    </span>
                  ) : k.state === "TODO" ? (
                    <span className="ui-row ui-wrap">
                      {k.console ? (
                        <a className="dt-btn dt-btn-sm" href={k.console.url} target="_blank" rel="noreferrer">Open {k.console.name} ↗</a>
                      ) : (
                        <span className="t-sm c-muted">Where it was issued</span>
                      )}
                      <Button size="sm" variant="ghost" loading={busy === `rot-${k.key}`} onClick={() => act({ action: "rotated", key: k.key }, `rot-${k.key}`)}>Done</Button>
                      <Button size="sm" variant="ghost" loading={busy === `skip-${k.key}`} onClick={() => act({ action: "skip", key: k.key, skip: true }, `skip-${k.key}`)}>Not in history</Button>
                    </span>
                  ) : (
                    <Badge tone="ok">ROTATED</Badge>
                  )}
                </div>

                <div className="ui-col" style={{ gap: 4 }}>
                  <span className="t-label c-muted">Update {k.envs.length} {k.envs.length === 1 ? "environment" : "environments"}</span>
                  {k.state === "ROTATED" ? (
                    <Button size="sm" variant="vault" onClick={() => setPasting(k)}>Paste new value</Button>
                  ) : k.state === "UPDATED" || k.state === "DEAD" ? (
                    <Badge tone="ok">{k.envs.map((e) => e.toUpperCase()).join(" · ")}</Badge>
                  ) : (
                    <span className="t-sm c-subtle">{k.state === "SKIPPED" ? "—" : "After rotating"}</span>
                  )}
                </div>

                <div className="ui-col" style={{ gap: 4 }}>
                  <span className="t-label c-muted">Verify</span>
                  {k.state === "DEAD" ? (
                    <span className="t-sm"><span className="c-ok">✓</span> new ≠ leaked<br /><span className="c-ok">✓</span> {k.check}</span>
                  ) : k.state === "UPDATED" ? (
                    <span className="ui-col" style={{ gap: 4 }}>
                      <span className="t-sm"><span className="c-ok">✓</span> new ≠ leaked<br /><span className="c-warn">!</span> {k.check}</span>
                      <span className="ui-row ui-wrap">
                        <Button size="sm" loading={busy === `chk-${k.key}`} loadingLabel="Checking…" onClick={() => act({ action: "check", key: k.key }, `chk-${k.key}`)}>Check again</Button>
                        {!k.check?.includes("still accepts") && (
                          <Button size="sm" variant="ghost" loading={busy === `cf-${k.key}`} onClick={() => act({ action: "confirm", key: k.key }, `cf-${k.key}`)}>I revoked it</Button>
                        )}
                      </span>
                    </span>
                  ) : (
                    <span className="t-sm c-subtle">{k.state === "SKIPPED" ? "—" : "After updating"}</span>
                  )}
                </div>
              </div>
            ))}
            <p className="t-sm c-muted" style={{ padding: "12px 16px", margin: 0 }}>
              We compare hashes only: the new value is never shown, and the leaked one is checked by calling the provider with it.
              Stripe, OpenAI, Resend and Postgres keys are tested automatically; for others you confirm.
            </p>
          </section>

          <section className="dt-panel">
            <div className="dt-panel-head">
              <span className="t-codesm c-beacon">5</span>
              <h2 className="dt-panel-title">Clean up</h2>
            </div>
            <div className="ui-col" style={{ padding: 16, gap: 12 }}>
              <label className="ui-row t-sm">
                <input
                  type="checkbox"
                  checked={!!resolved || ignored}
                  disabled={!!resolved}
                  onChange={(e) => setIgnored(e.target.checked)}
                  style={{ width: 16, height: 16, accentColor: "var(--beacon)" }}
                />
                Every <code className="dt-code">.env</code> file is in <code className="dt-code">.gitignore</code> (for example <code className="dt-code">.env*</code> with <code className="dt-code">!.env.example</code>)
              </label>
              <details className="t-sm">
                <summary style={{ cursor: "pointer" }}>Optional: remove it from history</summary>
                <div className="ui-col" style={{ gap: 8, paddingTop: 8 }}>
                  <span className="c-muted">Only after rotating. Rewrites history: every collaborator must re-clone. Replace .env.local with the file that was committed.</span>
                  <pre className="dt-term">{"git filter-repo --path .env.local --invert-paths\ngit push --force-with-lease"}</pre>
                </div>
              </details>
              <div className="ui-row ui-wrap" style={{ marginTop: 4 }}>
                {resolved ? (
                  <>
                    <Button variant="primary" disabled>Incident closed</Button>
                    <span className="t-sm c-muted">Closed {resolved}. Recorded in the project&apos;s History.</span>
                    <Link className="t-sm" href={`/projects/${slug}/leak-response?start=1`}>Start a new leak response</Link>
                  </>
                ) : (
                  <>
                    <Button variant="primary" disabled={!allDone || !ignored} loading={busy === "close"} onClick={() => act({ action: "close", ignored: true }, "close")}>
                      Close incident
                    </Button>
                    <span className="t-sm c-muted">
                      {!allDone ? "Every key must be rotated and verified first." : !ignored ? "Confirm .gitignore covers your .env files." : "Creates a record in the project's History."}
                    </span>
                  </>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      <PasteValue slug={slug} row={pasting} onClose={() => setPasting(null)} onDone={(msg) => { setAnnounce(msg); router.refresh(); }} />
    </>
  );
}

/** Paste-only, masked, cleared on close; saving needs step-up. */
function PasteValue({ slug, row, onClose, onDone }: { slug: string; row: LeakKeyRow | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [values, setValues] = useState<string[]>([]);
  const [phase, setPhase] = useState<"paste" | "verify">("paste");
  const [error, setError] = useState("");

  if (!row) return null;

  function close() {
    setValues([]);
    setPhase("paste");
    setError("");
    onClose();
  }

  async function verify(proof: StepUpProof) {
    const res = await fetch(`/api/projects/${slug}/leak`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "update",
        key: row!.key,
        values: row!.groups.map((envs, i) => ({ envs, value: values[i] ?? "" })),
        stepUp: proof,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string; lockedUntil?: string; check?: string };
    if (!res.ok) {
      // A problem with the value, not the proof: back to the paste field.
      if (data.code === "LEAK_REFUSED") {
        setError(data.error ?? "Couldn't save the new value.");
        setPhase("paste");
        return;
      }
      return { error: data.error ?? "That didn't work. Try again.", lockedUntil: data.lockedUntil };
    }
    const key = row!.key;
    close();
    onDone(`${key}: ${data.check ?? "saved"}.`);
  }

  return (
    <>
      <Dialog
        open
        onClose={close}
        title={<>New value · <code className="t-code">{row.key}</code></>}
        primary={{ label: "Verify and save", variant: "vault", disabled: row.groups.some((_, i) => !values[i]?.trim()) }}
        onConfirm={() => setPhase("verify")}
      >
        <p className="t-sm" style={{ margin: 0 }}>
          Paste the new key from {row.console?.name ?? "the provider"}. It replaces {row.key} in {row.envs.join(", ")}, then Dev
          Tower tests that the leaked {row.groups.length > 1 ? "values are" : "value is"} rejected.
        </p>
        {row.groups.map((envs, i) => (
        <div className="dt-field" key={envs.join()}>
          <label htmlFor={`leak-new-${i}`}>
            {row.groups.length > 1 ? `New value for ${envs.join(" and ")}` : "New value"} (paste only)
          </label>
          <input
            id={`leak-new-${i}`}
            className="dt-input"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={values[i] ?? ""}
            // Paste only: typing a secret by hand invites typos and shoulder-surfing.
            // A native listener: React's onBeforeInput doesn't carry inputType.
            ref={(el) => {
              if (!el) return;
              const onBeforeInput = (e: InputEvent) => {
                if (e.inputType !== "insertFromPaste" && !e.inputType.startsWith("delete")) e.preventDefault();
              };
              el.addEventListener("beforeinput", onBeforeInput);
              return () => el.removeEventListener("beforeinput", onBeforeInput);
            }}
            onChange={(e) => {
              const next = [...values];
              next[i] = e.target.value;
              setValues(next);
              setError("");
            }}
            aria-invalid={!!error}
            aria-describedby={error ? "leak-new-error" : "leak-new-help"}
          />
        </div>
        ))}
        {error ? (
          <span id="leak-new-error" className="dt-field-error" role="alert">{error}</span>
        ) : (
          <span id="leak-new-help" className="dt-field-help">Never shown, and cleared when this closes.</span>
        )}
      </Dialog>
      <StepUpDialog
        open={phase === "verify"}
        onClose={() => setPhase((p) => (p === "verify" ? "paste" : p))}
        reason={`Replacing ${row.key}`}
        onVerify={verify}
      />
    </>
  );
}
