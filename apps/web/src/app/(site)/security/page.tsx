import type { Metadata } from "next";
import type { CSSProperties } from "react";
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

const DECRYPTS = [
  "Showing or copying one for you, after your Passkey or 2FA",
  "Calling your model provider with your stored key, and checking Copilot prompts",
  "Building the salted fingerprints dt guard matches against",
  "Testing a leaked key",
  "Running backups and restores, and exporting your account",
];

/** The first number is how high the path is above each stop, matching the drawn line. */
const PATH = [
  [100, "On your machine", "dt scan reads your .env files. The terminal never prints a value."],
  [44, "Over HTTPS, once", "Values travel to Dev Tower one time, inside the scan request."],
  [16, "Encrypted on arrival", "AES-256-GCM with a fresh salt and IV for each value. The database only holds ciphertext."],
  [40, "Shown only to you", "After your Passkey or 2FA, for 30 seconds on the web. Then it’s hidden again."],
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
      <section className="s-night">
        <div className="s-wrap">
          <h1 className="s-h1">How Dev&nbsp;Tower protects your secrets</h1>
          <ol className="x-route" aria-label="How a secret travels">
            <svg viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden>
              <path d="M0 100C4.3 90.7 17.2 58 25.8 44S43 16.7 51.6 16 69.3 33.3 77.4 40 96.2 53.3 100 56" fill="none" stroke="#ffd58a" strokeWidth="2" strokeDasharray="10 9" vectorEffect="non-scaling-stroke" />
            </svg>
            {PATH.map(([y, title, body]) => (
              <li key={title} style={{ "--y": `${y}px` } as CSSProperties}><b>{title}</b> {body}</li>
            ))}
          </ol>
        </div>
      </section>

      <div className="s-wrap s-page">
        <div className="x-two">
          <section>
            <h2 className="s-h2">What is encrypted</h2>
            <p className="s-lead">With AES-256-GCM, at rest:</p>
            <ul className="s-list">
              {ENCRYPTED.map((e) => <li key={e}>{e}</li>)}
            </ul>
          </section>
          <section>
            <h2 className="s-h2">What isn’t encrypted</h2>
            <p className="s-lead">Enough to draw your map and send alerts:</p>
            <ul className="s-list">
              {STORED.map((e) => <li key={e}>{e}</li>)}
            </ul>
          </section>
        </div>

        <section className="s-aside">
          <div>
            <h2 className="s-h2">Our server can decrypt</h2>
            <p className="s-lead">The vault key lives with Dev Tower’s server, outside the database, so a stolen database alone is ciphertext. The server decrypts values only for work you ask for:</p>
          </div>
          <ul className="s-list">
            {DECRYPTS.map((d) => <li key={d}>{d}</li>)}
          </ul>
        </section>

        <div className="x-three">
          <section>
            <h2 className="s-h3">Backups open two ways</h2>
            <p className="s-text">
              Each backup gets its own random key, sealed for our server, so restore drills can prove it works, and, once you’ve made a Recovery Kit, sealed again for the kit. dt restore --kit opens it with your 24 words and no Dev Tower at all. The words never reach us.
            </p>
          </section>
          <section>
            <h2 className="s-h3">Adding access asks again</h2>
            <p className="s-text">
              Every account needs a Passkey and a 2FA app before anything opens. Revealing a value, restoring a database, creating a token, approving the CLI, pairing a phone and adding or removing a Passkey all ask again. Taking access away stays one click, so you can cut off a lost device fast.
            </p>
          </section>
          <section>
            <h2 className="s-h3">AI gets names, not values</h2>
            <p className="s-text">
              Copilot uses your own model key. Before a request leaves, every value from your vault and anything shaped like a secret becomes <span className="dt-redact">[REDACTED]</span>. AI agents connecting through MCP get names and statuses only, and every call is logged for you to read.
            </p>
          </section>
        </div>

        <section className="s-aside">
          <h2 className="s-h2">When things go wrong</h2>
          <dl>
            {FAILURES.map(([title, body]) => (
              <div key={title}>
                <dt className="s-h3">{title}</dt>
                <dd className="s-text">{body}</dd>
              </div>
            ))}
            <div>
              <dt className="s-h3">You find a hole in Dev Tower</dt>
              <dd className="s-text">
                Tell us first. <Link href="/security/disclosure">Our disclosure policy</Link> says how, and we reply within one business day.
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </>
  );
}
