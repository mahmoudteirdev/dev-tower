"use client";

import { createRecoveryKit } from "@dev-tower/backup/kit";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { CopyCommand } from "@/components/CopyCommand";
import { StepUpDialog, stepUpRequest, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Badge, Button, Field, Steps } from "@/components/ui";

const SHOW_SECONDS = 120;

function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

interface Props {
  email: string;
  kit: { kitId: string; createdAt: string; confirmedAt: string | null } | null;
}

/**
 * Create → save offline → confirm words 4 and 17. The words are made here and
 * live only in this page's memory; after the save step only words 4 and 17 are
 * kept, to check the user's copy.
 */
export function RecoveryKitFlow({ email, kit }: Props) {
  const router = useRouter();
  const [step, setStep] = useState(kit?.confirmedAt ? 3 : 0);
  const [verifying, setVerifying] = useState(false);
  const [words, setWords] = useState<string[] | null>(null);
  const [check, setCheck] = useState<[string, string] | null>(null);
  const [kitId, setKitId] = useState(kit?.kitId ?? "");
  const [secs, setSecs] = useState(SHOW_SECONDS);
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  // Which typed words don't match: [word 4, word 17].
  const [bad, setBad] = useState<[boolean, boolean] | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const savedRef = useRef<HTMLButtonElement>(null);

  // Words hide after two minutes on screen.
  useEffect(() => {
    if (step !== 1 || !words || secs <= 0) return;
    const t = setTimeout(() => setSecs((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [step, words, secs]);

  // Focus "I saved it" when the words appear (rAF doesn't run in a hidden tab).
  useEffect(() => {
    if (step === 1) savedRef.current?.focus();
  }, [step]);

  async function create(proof: StepUpProof) {
    const made = createRecoveryKit();
    const res = await stepUpRequest<{ kitId: string }>(
      "/api/recovery-kit",
      { kitId: made.kitId, publicKey: base64url(made.publicKey) },
      proof,
    );
    if ("error" in res) return res;
    setVerifying(false);
    setWords(made.words);
    setCheck([made.words[3]!, made.words[16]!]);
    setKitId(made.kitId);
    setSecs(SHOW_SECONDS);
    setStep(1);
  }

  function saved() {
    setWords(null);
    setStep(2);
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    const wrong: [boolean, boolean] = [a.trim().toLowerCase() !== check?.[0], b.trim().toLowerCase() !== check?.[1]];
    if (!check || wrong[0] || wrong[1]) {
      setBad(wrong);
      return;
    }
    setBusy(true);
    const res = await fetch("/api/recovery-kit/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kitId }),
    });
    setBusy(false);
    if (!res.ok) return setError("Couldn't save the confirmation. Try again.");
    setCheck(null);
    setStep(3);
    router.refresh();
  }

  function startOver() {
    setWords(null);
    setCheck(null);
    setA("");
    setB("");
    setBad(null);
    setError("");
    setStep(0);
  }

  async function copy() {
    if (!shown) return;
    await navigator.clipboard.writeText(
      `Dev Tower Recovery Kit · ${kitId}\n${shown.map((w, i) => `${i + 1}. ${w}`).join("\n")}`,
    );
    setCopied(true);
  }

  const confirmed = step === 3;
  // On screen (and in the print sheet) only during the save step's two minutes.
  const shown = step === 1 && secs > 0 ? words : null;

  return (
    <>
      <div className="ui-col" style={{ gap: 4 }}>
        <h1 className="t-title">Recovery Kit</h1>
        <Badge tone={confirmed ? "ok" : "warn"}>{confirmed ? "Confirmed" : "Not saved yet"}</Badge>
        <p className="t-body" style={{ margin: 0, maxWidth: "68ch" }}>
          Every backup is locked twice: with this server&apos;s key, and with your kit. The kit is 24 words that open your
          backups on your own machine, even if you lose your account or this server. Dev Tower keeps only its public half.
        </p>
      </div>

      <div className="dt-with-steps">
          <Steps
            label="Recovery Kit steps"
            current={step}
            steps={[
              { name: "Create", help: "24 words appear once" },
              { name: "Save offline", help: "On paper or in a password manager" },
              { name: "Confirm", help: "Type two words back" },
            ]}
          />

        <section style={{ minWidth: 0 }}>
          {step === 0 && (
            <div className="ui-col" style={{ gap: 12, alignItems: "flex-start" }}>
              <h2 className="t-heading">{kit ? "Make a new kit" : "Create your kit"}</h2>
              <span className="t-sm c-muted">
                We show the words once, after you verify. They&apos;re made in this browser and never sent to Dev Tower.
              </span>
              {kit && !kit.confirmedAt && (
                <Alert
                  tone="warn"
                  title="Your last kit was never confirmed"
                  body="Its words can't be shown again. Make a new kit; backups already locked to the old one can still be opened with the server's key."
                />
              )}
              <Button variant="vault" onClick={() => setVerifying(true)}>
                Verify and create kit
              </Button>
            </div>
          )}

          {step === 1 && (
            <div className="ui-col" style={{ gap: 12 }}>
              <div className="ui-row">
                <h2 className="t-heading">Save it somewhere offline</h2>
                <span className="t-sm c-muted" style={{ marginLeft: "auto" }}>
                  {shown ? `Shown once, hides in ${secs} s` : "Hidden"}
                </span>
              </div>
              {shown ? (
                <ol className="dt-kit-words" aria-label="Your 24 Recovery Kit words">
                  {shown.map((w, i) => (
                    <li key={i}>
                      <span className="c-muted">{String(i + 1).padStart(2, "0")}</span> {w}
                    </li>
                  ))}
                </ol>
              ) : (
                <Alert
                  tone="warn"
                  title="Words hidden"
                  body="If you saved them, continue. If not, start over to make a new kit; this one can't be shown again."
                />
              )}
              <div className="ui-row ui-wrap">
                <Button disabled={!shown} onClick={() => window.print()}>
                  Print or save PDF
                </Button>
                <Button disabled={!shown} onClick={copy}>
                  {copied ? "Copied" : "Copy for password manager"}
                </Button>
                <Button ref={savedRef} variant="primary" onClick={saved}>
                  I saved it
                </Button>
                {!shown && (
                  <Button variant="ghost" onClick={startOver}>
                    Start over
                  </Button>
                )}
              </div>
              <span className="t-sm c-muted">
                Don&apos;t screenshot it or paste it into chat. A photo in your camera roll syncs to the cloud.
              </span>
            </div>
          )}

          {step === 2 && (
            <form className="ui-col" style={{ gap: 12, maxWidth: 480 }} onSubmit={confirm}>
              <h2 className="t-heading">Prove you can read it</h2>
              <span className="t-sm c-muted">
                Type two words from your kit. This catches a smudged print or a half-saved note before you need it.
              </span>
              <div className="ui-row" style={{ alignItems: "flex-start" }}>
                <Field label="Word 4" value={a} autoComplete="off" spellCheck={false} onChange={(e) => (setA(e.target.value), setBad(null))} error={bad?.[0] ? "Doesn't match" : undefined} />
                <Field label="Word 17" value={b} autoComplete="off" spellCheck={false} onChange={(e) => (setB(e.target.value), setBad(null))} error={bad?.[1] ? "Doesn't match" : undefined} />
              </div>
              <div aria-live="polite">
                {bad && (
                  <span className="t-sm c-danger">Those don&apos;t match your kit. Check the print, or start over to make a new one.</span>
                )}
                {error && <span className="t-sm c-danger">{error}</span>}
              </div>
              <div className="ui-row">
                <Button type="submit" variant="primary" disabled={!a || !b} loading={busy} loadingLabel="Confirming…">
                  Confirm
                </Button>
                <Button variant="ghost" onClick={startOver}>
                  Start over
                </Button>
              </div>
            </form>
          )}

          {confirmed && (
            <div className="ui-col" style={{ gap: 12 }}>
              <Alert
                tone="ok"
                title="Recovery Kit confirmed"
                body={`Kit ${kitId}, confirmed ${kit?.confirmedAt && !check ? kit.confirmedAt : "just now"}. New backups are locked to it.`}
              />
              <h2 className="t-heading">Restore without an account</h2>
              <div>
                <CopyCommand command="dt restore --kit" label="dt restore --kit" />
              </div>
              <span className="t-sm c-muted">
                Lost the kit? Make a new one. New backups use the new kit; older ones stay locked to the old kit and
                this server&apos;s key.
              </span>
              <div>
                <Button onClick={startOver}>Make a new kit</Button>
              </div>
            </div>
          )}
        </section>
      </div>

      {shown && (
        <section className="dt-kit-print" aria-hidden>
          <p className="t-codesm">
            Dev Tower · {kitId} · created {new Date().toISOString().slice(0, 10)}
          </p>
          <h1>Backup Recovery Kit</h1>
          <p>
            For {email}. These 24 words decrypt every Dev Tower backup locked to this kit. Keep this page offline and
            private.
          </p>
          <ol className="dt-kit-words">
            {shown.map((w, i) => (
              <li key={i}>
                <span>{String(i + 1).padStart(2, "0")}</span> {w}
              </li>
            ))}
          </ol>
          <h2>If you lose access to your account</h2>
          <ol>
            <li>Install the Dev Tower CLI.</li>
            <li>Run dt restore --kit and type the 24 words.</li>
            <li>Point it at your backup folder, S3 bucket or Google Drive folder. It verifies and decrypts on your machine.</li>
          </ol>
          <p>Keep it printed, in a drawer or safe, or in a password manager&apos;s secure note. Never as a photo, in email or chat, or in a repo.</p>
          <p>Checked: ____ / ____ / ______</p>
        </section>
      )}

      <StepUpDialog open={verifying} onClose={() => setVerifying(false)} reason="Creating a Recovery Kit" onVerify={create} />
    </>
  );
}
