import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Security · Dev Tower" };

const STORED = [
  "Project, host and database names",
  "Env key names (e.g. DATABASE_URL), never values in the clear",
  "Statuses, sizes and timestamps",
  "Who did what, from which device",
];

const ENCRYPTED = [
  "Every secret value, in every environment",
  "The contents of your backups, and the keys to your S3 or Google Drive",
  "Your account export, sealed with your Recovery Kit",
];

const PATH = [
  ["On your machine", "dt scan reads your .env files. The terminal never prints a value."],
  ["Over HTTPS, once", "Values travel to Dev Tower one time, inside the scan request."],
  ["Encrypted on arrival", "AES-256-GCM with a fresh salt and IV for each value. The database only holds ciphertext."],
  ["Shown only to you", "After your Passkey or 2FA, for 30 seconds on the web, then hidden again."],
] as const;

const FAILURES = [
  ["You lose your phone", "Revoke it from any browser in one click. It can’t open the vault without Face ID and your 2FA code."],
  ["You lose your Passkey", "Sign in with a recovery code, then enroll a new one."],
  ["Dev Tower disappears", "Backups are ordinary encrypted files. Any copy of one opens with your Recovery Kit and the dt CLI, without us."],
  ["A key leaks into Git", "dt leak scan finds it in your history, the leak response walks you through rotating it, and keys we can test are checked to be dead."],
] as const;

export default function SecurityPage() {
  return (
    <>
      <section style={{ padding: "72px 0 40px" }}>
        <div className="s-wrap ui-col" style={{ gap: 16, alignItems: "flex-start" }}>
          <span className="s-eyebrow">Security</span>
          <h1 className="s-h1">How Dev Tower protects your secrets.</h1>
          <p className="s-lead">You’re trusting us with the keys to everything you’ve built. Here’s exactly what that means, including what we can and can’t do.</p>
        </div>
      </section>

      <section className="s-sec">
        <div className="s-wrap s-split" style={{ alignItems: "start" }}>
          <div className="s-card">
            <h2 className="t-heading" style={{ margin: 0 }}>What we store in the clear</h2>
            <span className="t-sm c-muted">Enough to draw your map and send alerts.</span>
            <ul className="s-list">
              {STORED.map((s) => (
                <li key={s}><span className="c-muted" aria-hidden>○</span><span className="t-sm">{s}</span></li>
              ))}
            </ul>
          </div>
          <div className="s-card">
            <h2 className="t-heading" style={{ margin: 0 }}>What we keep encrypted</h2>
            <span className="t-sm c-muted">At rest with AES-256-GCM. Your Recovery Kit words never reach us at all.</span>
            <ul className="s-list">
              {ENCRYPTED.map((s) => (
                <li key={s}><span style={{ color: "var(--vault)" }} aria-hidden>●</span><span className="t-sm">{s}</span></li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="s-sec">
        <div className="s-wrap ui-col" style={{ gap: 32 }}>
          <div className="ui-col" style={{ gap: 12 }}>
            <span className="s-eyebrow">How a secret travels</span>
            <h2 className="s-h2">Four steps, and a value is never shown without proof.</h2>
          </div>
          <ol className="s-grid3" style={{ listStyle: "none", margin: 0, padding: 0, gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))" }}>
            {PATH.map(([title, body], i) => (
              <li key={title} className="s-card">
                <span className="s-eyebrow">Step {i + 1}</span>
                <span className="t-heading">{title}</span>
                <span className="t-sm c-muted">{body}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="s-sec">
        <div className="s-wrap s-split" style={{ alignItems: "start" }}>
          <div className="ui-col" style={{ gap: 16 }}>
            <span className="s-eyebrow">Who holds the keys</span>
            <h2 className="s-h2">Plainly: our server can decrypt.</h2>
            <p className="s-lead">
              The vault key lives with Dev Tower’s server, outside the database, so a stolen database alone is ciphertext. The server decrypts values only for work you ask for: showing or copying one for you after step-up, calling your model provider with your stored key, checking Copilot prompts, building the salted fingerprints dt guard matches against, testing a leaked key, exporting your account, and running backups and restores.
            </p>
          </div>
          <div className="ui-col" style={{ gap: 16 }}>
            <span className="s-eyebrow">Backups</span>
            <h2 className="s-h2">Two ways in, one of them only yours.</h2>
            <p className="s-lead">
              Each backup gets its own random key, sealed for our server, so restore drills can prove it works, and, once you’ve made a Recovery Kit, sealed again for the kit. dt restore --kit opens it with your 24 words and no Dev Tower at all.
            </p>
          </div>
        </div>
      </section>

      <section className="s-sec">
        <div className="s-wrap s-split" style={{ alignItems: "start" }}>
          <div className="ui-col" style={{ gap: 16 }}>
            <span className="s-eyebrow">Proof before power</span>
            <h2 className="s-h2">Passkey and 2FA, then again for anything that adds access.</h2>
            <p className="s-lead">
              Every account needs a Passkey and a 2FA app before anything opens. Revealing a value, restoring a database, creating a token, approving the CLI, pairing a phone and adding or removing a Passkey all ask again. Taking access away stays one click, so you can cut off a lost device fast.
            </p>
          </div>
          <div className="ui-col" style={{ gap: 16 }}>
            <span className="s-eyebrow">AI without the leak</span>
            <h2 className="s-h2">The assistant sees <span className="dt-redact" style={{ fontSize: "0.6em", lineHeight: 1.4 }}>[REDACTED]</span></h2>
            <p className="s-lead">
              Copilot uses your own model key. Before a request leaves, every value from your vault and anything shaped like a secret is replaced. AI agents connecting through MCP get names and statuses only, and every call is logged for you to read.
            </p>
          </div>
        </div>
      </section>

      <section className="s-sec">
        <div className="s-wrap ui-col" style={{ gap: 32 }}>
          <div className="ui-col" style={{ gap: 12 }}>
            <span className="s-eyebrow">When things go wrong</span>
            <h2 className="s-h2">What happens next.</h2>
          </div>
          <div className="s-grid3">
            {FAILURES.map(([title, body]) => (
              <div key={title} className="s-card">
                <span className="t-heading">{title}</span>
                <span className="t-sm c-muted">{body}</span>
              </div>
            ))}
          </div>
          <p className="t-body c-muted" style={{ margin: 0 }}>
            Found a vulnerability? Email <a href="mailto:security@devtower.app">security@devtower.app</a>. We reply within one business day. <Link href="/security/disclosure">Read our disclosure policy</Link>
          </p>
        </div>
      </section>
    </>
  );
}
