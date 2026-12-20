import type { Metadata } from "next";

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
      <>Anything that reveals a secret value or a backup, or lets someone skip step-up</>,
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
    <div className="s-wrap" style={{ padding: "72px 24px" }}>
      <article className="s-prose">
        <div role="note" style={{ padding: "12px 16px", border: "1px solid var(--warn)", borderRadius: 10 }}>
          <strong>Draft.</strong> <span className="c-muted">The PGP key and the security mailbox are set up before launch.</span>
        </div>
        <div className="ui-col" style={{ gap: 16 }}>
          <span className="s-eyebrow">Security</span>
          <h1 className="s-h1">Report a vulnerability</h1>
          <p className="s-lead">If you found a way to read something you shouldn’t, we want to hear it first. We won’t take legal action against good-faith research that follows this page.</p>
        </div>
        {SECTIONS.map((s) => (
          <section key={s.title} className="ui-col" style={{ gap: 12 }}>
            <h2 className="t-heading">{s.title}</h2>
            <ul className="ui-col" style={{ gap: 8, margin: 0, paddingLeft: 20 }}>
              {s.items.map((item, i) => (
                <li key={i} className="t-body">{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <section className="ui-col" style={{ gap: 12 }}>
          <h2 className="t-heading">Thanks</h2>
          <p className="t-body c-muted">No reports yet. Be the first name here.</p>
        </section>
      </article>
    </div>
  );
}
