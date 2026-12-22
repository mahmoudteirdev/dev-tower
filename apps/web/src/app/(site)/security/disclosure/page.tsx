import type { Metadata } from "next";
import { Alert } from "@/components/ui";

export const metadata: Metadata = { title: "Report a vulnerability · Dev Tower" };

const SECTIONS = [
  {
    title: "How to report",
    items: [
      <>Email <a href="mailto:security@devtower.app">security@devtower.app</a>. Encrypt with our key if you can: <code className="dt-code">[PGP FINGERPRINT]</code>.</>,
      <>Include steps to reproduce, what you could access, and your account email if you used one.</>,
      <>Use your own test account. Never access, change or keep another user’s data.</>,
    ],
  },
  {
    title: "What we promise",
    items: [
      <>A reply from a person within one business day.</>,
      <>A fix plan within 7 days for anything that exposes secrets, backups or accounts.</>,
      <>Credit on this page when it’s fixed, if you want it.</>,
    ],
  },
  {
    title: "In scope",
    items: [
      <>devtower.app and its API</>,
      <>The dt CLI, the mobile app and the MCP server</>,
      <>Anything that reveals a secret value or a backup, or lets someone skip the Passkey or 2FA check</>,
    ],
  },
  {
    title: "Out of scope",
    items: [
      <>Denial of service and load testing</>,
      <>Social engineering of staff or users</>,
      <>Reports from automated scanners without a working example</>,
      <>Issues in your own S3, Drive or provider accounts</>,
    ],
  },
];

export default function DisclosurePage() {
  return (
    <div className="s-wrap s-page" style={{ gap: 48 }}>
      <Alert tone="warn" title="Draft" body="The PGP key and the security mailbox are set up before launch." />
      <div className="ui-col" style={{ gap: 16 }}>
        <h1 className="t-title">Report a vulnerability</h1>
        <p className="s-text">If you found a way to read something you shouldn’t, we want to hear it first. We won’t take legal action against good-faith research that follows this page.</p>
      </div>
      <div className="s-topics">
        {SECTIONS.map((s) => (
          <section key={s.title} className="s-topic">
            <h2 className="t-heading">{s.title}</h2>
            <ul>
              {s.items.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
          </section>
        ))}
        <section className="s-topic">
          <h2 className="t-heading">Thanks</h2>
          <p className="s-text">No reports yet.</p>
        </section>
      </div>
    </div>
  );
}
