"use client";

import { ArrowClockwise, Copy, Play, X } from "@phosphor-icons/react/dist/ssr";
import { useCallback, useState, type ReactNode } from "react";
import {
  Alert,
  Badge,
  Button,
  Dialog,
  Field,
  IconButton,
  Kpi,
  Meter,
  OtpInput,
  Panel,
  RouteTabs,
  SecretValue,
  Steps,
  Strip,
  StripList,
  TabPanel,
  Tabs,
  Terminal,
  WorkspaceSwitcher,
} from "@/components/ui";
import { ThemePicker } from "@/components/ThemePicker";
import { StepUpDialog, type StepUpFailure, type StepUpProof } from "@/components/StepUpDialog";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel title={title}>
      <div className="dt-stage">{children}</div>
    </Panel>
  );
}

export function KitGallery() {
  const [backingUp, setBackingUp] = useState(false);
  const [tab, setTab] = useState("env");

  const [code, setCode] = useState("");
  const [tries, setTries] = useState(3);
  const [codeError, setCodeError] = useState("");

  const [dialog, setDialog] = useState<null | "stepup" | "invite" | "confirm">(null);
  const [email, setEmail] = useState("");
  const [typedName, setTypedName] = useState("");

  // Demo value only; real values come from the vault after step-up.
  const [secret, setSecret] = useState<{ value: string; until: number } | null>(null);
  const hideSecret = useCallback(() => setSecret(null), []);

  // Demo verifier: 123456 is the right code; a Passkey proof is accepted as is.
  // In the app, onVerify sends the proof with the real request (stepUpRequest).
  async function demoVerify(proof: StepUpProof): Promise<StepUpFailure | void> {
    await new Promise((r) => setTimeout(r, 400));
    if (proof.method === "totp" && proof.code !== "123456") {
      return { error: "Code didn't match. (Demo: the code is 123456.)" };
    }
    setDialog(null);
    setSecret({ value: "sk_test_DEMO-not-a-real-key", until: Date.now() + 30_000 });
  }

  function checkCode(c: string) {
    if (c === "123456") {
      setCodeError("");
      setTries(3);
    } else {
      const left = tries - 1;
      setTries(left);
      setCodeError(left > 0 ? `Code didn't match. ${left} ${left === 1 ? "try" : "tries"} left.` : "Locked for 60 s.");
      setCode("");
    }
  }

  return (
    <main id="main" className="ui-content" style={{ margin: "0 auto" }}>
      <h1 className="t-title">Component kit</h1>
      <ThemePicker />

      <StripList label="Projects" columns="1.4fr 1fr 1fr 1.4fr">
        <Strip tone="danger">
          <span className="strip-name">shop-api</span>
          <span className="c-muted">Vercel</span>
          <span><Badge tone="danger">Shared host</Badge> <code className="dt-code">ep-demo.neon.tech</code></span>
          <span className="ui-row" style={{ justifyContent: "space-between" }}><b>.env isn&apos;t in .gitignore</b> <Button size="sm">Respond</Button></span>
        </Strip>
        <Strip tone="danger-soft">
          <span className="strip-name">blog-cms</span>
          <span className="c-muted">Cloudflare</span>
          <span>Neon Postgres</span>
          <Badge tone="danger">Shared host</Badge>
        </Strip>
        <Strip tone="warn">
          <span className="strip-name">invoice-app</span>
          <span className="c-muted">Vercel</span>
          <span><Badge tone="danger">Shared host</Badge> <code className="dt-code">ep-demo.neon.tech</code></span>
          <Badge tone="warn">2 keys differ</Badge>
        </Strip>
        <Strip>
          <span className="strip-name">portfolio</span>
          <span>Vercel</span>
          <span className="c-muted">No database</span>
          <Badge tone="ok">Healthy</Badge>
        </Strip>
      </StripList>

      <table className="ui-table is-strips">
        <thead><tr><th>Project</th><th>Taken</th><th>Check</th></tr></thead>
        <tbody>
          <tr><td>invoice-app</td><td className="c-muted">3 h ago</td><td><Badge tone="ok">Verified</Badge></td></tr>
          <tr><td>shop-api</td><td className="c-muted">Yesterday</td><td><Badge>Not checked</Badge></td></tr>
        </tbody>
      </table>

      <Section title="Button">
        <Button variant="primary">Run backup</Button>
        <Button>Re-scan</Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="danger">Restore</Button>
        <Button variant="vault">Verify and reveal</Button>
        <Button size="sm" variant="vault">Reveal</Button>
        <Button size="sm" variant="danger">Restore</Button>
        <Button size="touch">Touch 44</Button>
        <Button variant="primary" disabled>Run backup</Button>
        <Button size="sm" disabled>Locked 60 s</Button>
        <Button
          variant="primary"
          icon={<Play className="dt-icon" aria-hidden />}
          loading={backingUp}
          loadingLabel="Backing up…"
          onClick={() => {
            setBackingUp(true);
            setTimeout(() => setBackingUp(false), 2500);
          }}
        >
          Run backup
        </Button>
        <Button loading loadingLabel="Scanning…" icon={<ArrowClockwise className="dt-icon" aria-hidden />}>
          Re-scan
        </Button>
      </Section>

      <Section title="Icon button">
        <IconButton label="Copy STRIPE_SECRET_KEY" icon={<Copy className="dt-icon" aria-hidden />} />
        <IconButton label="Re-scan shop-api" icon={<ArrowClockwise className="dt-icon" aria-hidden />} />
        <IconButton label="Close" size="touch" icon={<X className="dt-icon" aria-hidden />} />
      </Section>

      <Section title="Badge">
        <Badge tone="ok">Healthy</Badge>
        <Badge tone="warn">Differs</Badge>
        <Badge tone="danger">Leak</Badge>
        <Badge>Paused</Badge>
        <Badge env="local" />
        <Badge env="preview" />
        <Badge env="production" />
      </Section>

      <Panel title="Alert">
        <div className="dt-stack" style={{ padding: 16 }}>
          <Alert tone="danger" title="Backup to S3 failed" body="Access denied on bucket dt-backups. Next retry at 14:30 UTC; the last good backup stays restorable." action={<Button size="sm">Retry now</Button>} />
          <Alert tone="warn" title="DATABASE_URL differs between preview and production" body="Check that preview isn't writing to the production database." />
          <Alert tone="ok" title="Restore drill passed" body="Row counts match on all 14 tables." />
          <Alert tone="vault" title="Save your Recovery Kit" body="Without it, nobody can decrypt your backups if you lose your Passkey." action={<Button size="sm" variant="vault">Create kit</Button>} />
        </div>
      </Panel>

      <Panel title="Panel with actions" actions={<Button size="sm">Export CSV</Button>}>
        <p className="t-sm c-muted" style={{ padding: 16 }}>No history yet. Changes appear here after the first scan.</p>
      </Panel>

      <div className="ui-kpis">
        <Kpi label="Backups" value="13 / 14" hint="1 failed today" href="/backups" />
        <Kpi label="Projects" value="9" hint="2 drifting" />
        <Kpi label="Monthly cost" value={<span title="Neon doesn't report cost on the free tier">—</span>} hint="Storage not connected" />
        <Kpi label="Alerts" value="0" hint="Nothing needs you right now" />
      </div>

      <Panel title="Tabs">
        <div style={{ padding: "0 16px 16px" }}>
          <Tabs
            idPrefix="kit"
            label="Project sections"
            active={tab}
            onChange={setTab}
            items={[
              { id: "env", label: "Env matrix" },
              { id: "runbooks", label: "Runbooks" },
              { id: "history", label: "History" },
            ]}
          />
          <TabPanel idPrefix="kit" id="env" active={tab}><p className="t-sm" style={{ paddingTop: 12 }}>Env matrix panel. Use ← → to move between tabs.</p></TabPanel>
          <TabPanel idPrefix="kit" id="runbooks" active={tab}><p className="t-sm" style={{ paddingTop: 12 }}>Runbooks panel.</p></TabPanel>
          <TabPanel idPrefix="kit" id="history" active={tab}><p className="t-sm" style={{ paddingTop: 12 }}>History panel.</p></TabPanel>
          <div style={{ marginTop: 24 }}>
            <RouteTabs
              label="Settings"
              active="team"
              items={[
                { id: "security", label: "Security", href: "/kit#security" },
                { id: "team", label: "Team", href: "/kit#team" },
                { id: "billing", label: "Billing", href: "/kit#billing" },
              ]}
            />
          </div>
        </div>
      </Panel>

      <Panel title="Field and TOTP code">
        <div className="ui-grid2" style={{ padding: 16, gap: 16 }}>
          <Field label="Project name" placeholder="acme-prod" />
          <Field label="Project name" placeholder="acme-prod" help="Required to confirm." />
          <Field label="Project name" defaultValue="acme_prod" error="Type acme-prod exactly." />
          <Field label="Project name" placeholder="Locked" disabled />
          <Field label="New value for STRIPE_SECRET_KEY" pasteOnly help="Paste only. Typing is blocked." />
          <div className="dt-field">
            <span className="t-label c-muted" id="kit-otp-label">Authenticator code (try 123456)</span>
            <OtpInput
              value={code}
              onChange={setCode}
              onComplete={checkCode}
              invalid={!!codeError}
              disabled={tries === 0}
              describedBy="kit-otp-note"
            />
            <span id="kit-otp-note" className={codeError ? "dt-field-error" : "dt-field-help"} aria-live={codeError ? "assertive" : "polite"}>
              {codeError || "Paste works; focus moves cell to cell."}
            </span>
          </div>
        </div>
      </Panel>

      <Section title="Dialog">
        <Button variant="vault" onClick={() => setDialog("stepup")}>Verify and reveal</Button>
        <Button variant="primary" onClick={() => setDialog("invite")}>Invite member</Button>
        <Button variant="danger" onClick={() => setDialog("confirm")}>Restore backup…</Button>
      </Section>

      <Panel title="Steps">
        <div style={{ padding: 16, maxWidth: 520 }}>
          <Steps
            label="Recovery Kit"
            current={1}
            steps={[
              { name: "Verify it's you", help: "Passkey or 6-digit code." },
              { name: "Write down 24 words", help: "Shown once. Keep them offline." },
              { name: "Confirm words 4 and 17" },
              { name: "Print or save to a password manager" },
            ]}
          />
        </div>
      </Panel>

      <Panel title="Secret value">
        <SecretValue
          name="STRIPE_SECRET_KEY"
          env="production"
          value={secret?.value}
          revealedUntil={secret?.until}
          onExpire={hideSecret}
          actions={
            secret ? (
              <IconButton label="Copy STRIPE_SECRET_KEY" icon={<Copy className="dt-icon" aria-hidden />} />
            ) : (
              <Button size="sm" variant="vault" onClick={() => setDialog("stepup")}>
                Reveal
              </Button>
            )
          }
        />
        <SecretValue name="DATABASE_URL" env="preview" actions={<Button size="sm" variant="vault">Reveal</Button>} />
        <SecretValue name="RESEND_API_KEY" env="production" status="missing" />
        <SecretValue name="UPSTASH_REDIS_REST_TOKEN_WITH_A_VERY_LONG_NAME" env="local" status="failed" />
      </Panel>

      <Panel title="Terminal">
        <div style={{ padding: 16 }}>
          <Terminal label="dt scan output">
            <span className="p">$</span> dt scan ~/code{"\n"}
            <span className="d">Scanning 12 folders…</span>{"\n"}
            <span className="ok">✓</span> shop-api      Vercel · Neon · Upstash{"\n"}
            <span className="warn">!</span> blog          DATABASE_URL differs (preview ≠ production){"\n"}
            <span className="err">✗</span> dalwi         .env not in .gitignore{"\n"}
            <span className="v">secrets redacted</span> <span className="d">· 0 values left this machine</span>
          </Terminal>
        </div>
      </Panel>

      <Panel title="Meter and workspace switcher">
        <div className="ui-grid2" style={{ padding: 16, gap: 24 }}>
          <div className="dt-stack">
            <Meter label="Projects" value={5} max={10} valueText="5 of 10" />
            <Meter label="Seats" value={9} max={10} valueText="9 of 10 · 90%" />
          </div>
          <div style={{ maxWidth: 240 }}>
            <WorkspaceSwitcher workspace="Personal" plan="Studio" count={3} />
          </div>
        </div>
      </Panel>

      <StepUpDialog
        open={dialog === "stepup"}
        onClose={() => setDialog(null)}
        reason="Revealing STRIPE_SECRET_KEY"
        onVerify={demoVerify}
      />

      <Dialog
        open={dialog === "invite"}
        onClose={() => setDialog(null)}
        title="Invite to Personal"
        primary={{ label: "Verify and send invite", disabled: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) }}
        onConfirm={() => setDialog(null)}
      >
        <Field label="Email" type="email" placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        <p className="t-sm c-muted">They set up a Passkey and 2FA before they can open anything. Adding access asks for your step-up.</p>
      </Dialog>

      <Dialog
        open={dialog === "confirm"}
        onClose={() => {
          setDialog(null);
          setTypedName("");
        }}
        title="Restore shop-api from Dec 11?"
        tone="plain"
        primary={{ label: "Verify and restore", variant: "danger", disabled: typedName !== "shop-api" }}
        onConfirm={() => setDialog(null)}
      >
        <p className="t-sm">This replaces the production database with the Dec 11 snapshot.</p>
        <Field label="Type shop-api to confirm" value={typedName} onChange={(e) => setTypedName(e.target.value)} autoComplete="off" />
      </Dialog>
    </main>
  );
}
