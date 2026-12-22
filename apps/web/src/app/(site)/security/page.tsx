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

const DECRYPTS = [
  "Showing or copying one for you, after your Passkey or 2FA",
  "Calling your model provider with your stored key, and checking Copilot prompts",
  "Building the salted fingerprints dt guard matches against",
  "Testing a leaked key",
  "Running backups and restores, and exporting your account",
];

const PATH = [
  ["On your machine", "dt scan reads your .env files. The terminal never prints a value."],
  ["Over HTTPS, once", "Values travel to Dev Tower one time, inside the scan request."],
  ["Encrypted on arrival", "AES-256-GCM with a fresh salt and IV for each value. The database only holds ciphertext."],
  ["Shown only to you", "After your Passkey or 2FA, for 30 seconds on the web. Then it’s hidden again."],
] as const;

const FAILURES = [
  ["You lose your phone", "Revoke it from any browser in one click. It can’t open the vault without Face ID and your 2FA code."],
  ["You lose your Passkey", "Sign in with a recovery code, then enroll a new one."],
  ["Dev Tower disappears", "Backups are ordinary encrypted files. Any copy of one opens with your Recovery Kit and the dt CLI, without us."],
  ["A key leaks into Git", "dt leak scan finds it in your history, the leak response walks you through rotating it, and keys we can test are checked to be dead."],
] as const;

export default function SecurityPage() {
  return (
    <div className="s-wrap s-page">
      <h1 className="s-h1">How Dev&nbsp;Tower protects your secrets</h1>

      <div className="s-topics" style={{ gap: 64 }}>
        <section className="s-topic">
          <h2 className="t-heading">How a secret travels</h2>
          <ol>
            {PATH.map(([title, body]) => (
              <li key={title}><strong>{title}.</strong> {body}</li>
            ))}
          </ol>
        </section>

        <section className="s-topic">
          <h2 className="t-heading">Our server can decrypt</h2>
          <div>
            <p className="s-text">The vault key lives with Dev Tower’s server, outside the database, so a stolen database alone is ciphertext. The server decrypts values only for work you ask for:</p>
            <ul>
              {DECRYPTS.map((d) => <li key={d}>{d}</li>)}
            </ul>
          </div>
        </section>

        <section className="s-topic">
          <h2 className="t-heading">What is encrypted</h2>
          <div>
            <p className="s-text">With AES-256-GCM, at rest:</p>
            <ul>
              {ENCRYPTED.map((e) => <li key={e}>{e}</li>)}
            </ul>
          </div>
        </section>

        <section className="s-topic">
          <h2 className="t-heading">What isn’t encrypted</h2>
          <div>
            <p className="s-text">Enough to draw your map and send alerts:</p>
            <ul>
              {STORED.map((e) => <li key={e}>{e}</li>)}
            </ul>
          </div>
        </section>

        <section className="s-topic">
          <h2 className="t-heading">Backups open two ways</h2>
          <p className="s-text">
            Each backup gets its own random key, sealed for our server, so restore drills can prove it works, and, once you’ve made a Recovery Kit, sealed again for the kit. dt restore --kit opens it with your 24 words and no Dev Tower at all. The words never reach us.
          </p>
        </section>

        <section className="s-topic">
          <h2 className="t-heading">Adding access asks again</h2>
          <p className="s-text">
            Every account needs a Passkey and a 2FA app before anything opens. Revealing a value, restoring a database, creating a token, approving the CLI, pairing a phone and adding or removing a Passkey all ask again. Taking access away stays one click, so you can cut off a lost device fast.
          </p>
        </section>

        <section className="s-topic">
          <h2 className="t-heading">AI gets names, not values</h2>
          <p className="s-text">
            Copilot uses your own model key. Before a request leaves, every value from your vault and anything shaped like a secret becomes <span className="dt-redact">[REDACTED]</span>. AI agents connecting through MCP get names and statuses only, and every call is logged for you to read.
          </p>
        </section>
      </div>

      <section className="ui-col" style={{ gap: 40 }}>
        <h2 className="t-title">When things go wrong</h2>
        <dl className="s-topics">
          {FAILURES.map(([title, body]) => (
            <div key={title} className="s-topic">
              <dt className="t-sub">{title}</dt>
              <dd className="s-text">{body}</dd>
            </div>
          ))}
          <div className="s-topic">
            <dt className="t-sub">You find a hole in Dev Tower</dt>
            <dd className="s-text">
              Email <a href="mailto:security@devtower.app">security@devtower.app</a>. We reply within one business day. <Link href="/security/disclosure">Read our disclosure policy</Link>
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
