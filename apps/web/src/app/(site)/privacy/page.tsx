import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui";

export const metadata: Metadata = { title: "Privacy · Dev Tower" };

/**
 * A design draft, not a policy: a lawyer writes the final text, and every
 * [BRACKET] stays visible until it's filled.
 */
const SECTIONS: { title: string; body: ReactNode }[] = [
  {
    title: "What we collect",
    body: (
      <>
        <p><strong>Account:</strong> name, email, Passkey public keys and your 2FA setup (never your 2FA secret in readable form).</p>
        <p><strong>Your stack:</strong> project, host and database names, env key names, statuses, sizes and timestamps.</p>
        <p><strong>Secret values:</strong> stored encrypted with AES-256-GCM and shown only to you after your Passkey or 2FA. Our server holds the encryption key; the Security page explains when it decrypts.</p>
        <p><strong>Model and storage keys:</strong> a Claude, Gemini or OpenAI key, S3 keys or a Google Drive token you add are stored encrypted like your other secrets.</p>
        <p><strong>Activity:</strong> an audit log of sign-ins, reveals, restores and tokens, with the device used.</p>
        <p><strong>Page speed:</strong> how fast pages open, with your country, browser, device type and connection speed. Project names, run ids and anything after “?” in an address are left out, and invite, recovery and CLI approval pages send nothing.</p>
        <p><strong>Billing:</strong> your plan. Card details will stay with our payment provider, [PAYMENT PROVIDER].</p>
      </>
    ),
  },
  {
    title: "What never reaches us",
    body: <p>Your Recovery Kit words: only the kit’s public key is stored. And what Copilot sends to your model provider has every vault value redacted first.</p>,
  },
  {
    title: "Where it lives",
    body: <p>Account and map data are stored in [REGION] with [HOSTING PROVIDER]. Backups are written, encrypted, to the S3 bucket or Google Drive a workspace connects, or to [BACKUP STORAGE] if it hasn’t connected one.</p>,
  },
  {
    title: "Who else touches it",
    body: (
      <>
        <p>[HOSTING PROVIDER]: runs our servers. Resend: sends sign-up codes, invites, recovery links and security notices, so it handles your email address and what those emails say. [PAYMENT PROVIDER]: handles cards and invoices.</p>
        <p>Vercel Speed Insights: receives the page speed data. It sets no cookies. It uses a device id that changes every day, and Vercel says the data isn’t tied to your identity or IP address.</p>
        <p>Your own AI provider, only if you connect one, and only redacted text. We don’t sell data, show ads or train models on your content.</p>
      </>
    ),
  },
  {
    title: "How long we keep it",
    body: <p>While your account is open. Deleted accounts: erased 7 days after you ask. Audit logs: [RETENTION PERIOD], so you can investigate past incidents.</p>,
  },
  {
    title: "Cookies",
    body: <p>Only ones the site needs: your sign-in, the workspace you last opened, a mark that you’ve signed in here before (so an ended session is explained), and your light or dark theme if you pick one. None track you.</p>,
  },
  {
    title: "Your controls",
    body: <p>Export everything or delete your account any time in Settings › Account. Questions: <code className="dt-code">[PRIVACY EMAIL]</code>.</p>,
  },
];

export default function PrivacyPage() {
  return (
    <div className="s-wrap s-page" style={{ gap: 48 }}>
      <Alert tone="warn" title="Design draft, not legal text" body="A lawyer writes the final policy, and every [BRACKET] is filled before launch." />
      <div>
        <h1 className="s-h1">Privacy</h1>
        <p className="s-lead">
          We keep what we need to draw your map and send alerts. Secret values and backups are encrypted, and your Recovery Kit opens backups without us. See <Link href="/security">Security</Link> for exactly who can decrypt what.
        </p>
        <p className="t-sm c-muted" style={{ marginTop: 16 }}>Last updated [DATE]. Applies to dev-tower.vercel.app, the dt CLI, the mobile app and the MCP server.</p>
      </div>
      <div className="s-topics">
        {SECTIONS.map((s) => (
          <section key={s.title} className="s-topic">
            <h2 className="s-h3">{s.title}</h2>
            <div className="s-text">{s.body}</div>
          </section>
        ))}
      </div>
    </div>
  );
}
