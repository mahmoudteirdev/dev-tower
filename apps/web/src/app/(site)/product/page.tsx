import type { Metadata } from "next";
import Link from "next/link";
import { CommandCenterView } from "@/components/CommandCenterView";
import { Logo } from "@/components/site/Logo";
import { PLANS } from "@/lib/plans";
import { DEMO_COMMAND_CENTER } from "@/lib/site-demo";

export const metadata: Metadata = {
  title: "Dev Tower · Every database, accounted for",
  description: "Dev Tower maps your apps to their hosting and databases, catches .env drift and leaks, and keeps encrypted backups you can restore.",
};

const FEATURES = [
  ["Map", "See what talks to what", "dt scan reads your repos and draws Project → Hosting → Database → Service. Two apps on one database? You’ll see it."],
  ["Env", "Catch drift and leaks", "Local, preview and production side by side, masked. Leaked keys get a guided rotation, not just a warning."],
  ["Backups", "Backups you’ve actually restored", "Encrypted with AES-256-GCM, stored in a folder, S3 or Google Drive, and restored into a scratch database by a restore drill to prove they work."],
  ["Gate", "Passkey + 2FA, no exceptions", "Nothing opens until both are set. Revealing a secret or restoring data asks again, every time."],
  ["AI", "An assistant that never sees secrets", "Ask about your stack with your own Claude, Gemini or OpenAI key. Values are redacted before anything leaves."],
  ["Everywhere", "Phone, terminal and agents", "Alerts and the vault on your phone behind Face ID, dt in your terminal and as a pre-commit hook, and a read-only MCP server for agents."],
] as const;

const PROBLEMS = [
  ["“Which database is this app using?”", "Two projects quietly share one Neon host until a migration breaks both."],
  ["“Why does production behave differently?”", "A key changed in one environment and nobody wrote it down."],
  ["“Do my backups even work?”", "They’re probably running. Nobody has ever restored one."],
] as const;

export default function LandingPage() {
  return (
    <>
      <section style={{ padding: "88px 0 40px" }}>
        <div className="s-wrap ui-col" style={{ gap: 24, alignItems: "flex-start" }}>
          <span className="dt-badge dt-badge-plain dt-badge-beacon">For developers with more side projects than ops time</span>
          <h1 className="s-h1">
            Every database,
            <br />
            accounted for.
          </h1>
          <p className="s-lead">
            Dev Tower maps your apps to their hosting and databases, catches .env drift and leaks, and keeps encrypted backups you’ve actually restored. On the web, your phone, your terminal and your AI agents.
          </p>
          <div className="ui-row ui-wrap" style={{ gap: 12 }}>
            <Link className="dt-btn dt-btn-primary dt-btn-touch" href="/sign-in" style={{ padding: "0 22px" }}>Start free</Link>
            <Link className="dt-btn dt-btn-touch" href="/pricing" style={{ padding: "0 22px" }}>See pricing</Link>
          </div>
          <span className="t-sm c-muted">
            Free for {PLANS.HOBBY.projects} projects · <code className="dt-code">dt scan ~/code</code>
          </span>
        </div>
      </section>

      <section style={{ padding: "0 0 72px" }}>
        <div className="s-wrap">
          <div className="s-shot" role="img" aria-label="The Dev Tower Command Center with six example projects: a leak, a shared database host, drift and a failed backup.">
            <div className="s-shot-inner ui-content" inert>
              <CommandCenterView ws={DEMO_COMMAND_CENTER} viewer={false} scan="dt scan ~/code" />
            </div>
          </div>
        </div>
      </section>

      <section className="s-sec">
        <div className="s-wrap ui-col" style={{ gap: 32 }}>
          <div className="ui-col" style={{ gap: 12 }}>
            <span className="s-eyebrow">The problem</span>
            <h2 className="s-h2">Six apps, four providers, one head trying to remember it all.</h2>
          </div>
          <div className="s-grid3">
            {PROBLEMS.map(([q, a]) => (
              <div key={q} className="s-card">
                <span className="t-sub">{q}</span>
                <span className="t-sm c-muted">{a}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="s-sec">
        <div className="s-wrap ui-col" style={{ gap: 32 }}>
          <div className="ui-col" style={{ gap: 12 }}>
            <span className="s-eyebrow">What you get</span>
            <h2 className="s-h2">One calm place for the stuff that keeps you up.</h2>
          </div>
          <div className="s-grid3">
            {FEATURES.map(([eyebrow, title, body]) => (
              <div key={eyebrow} className="s-card">
                <span className="s-eyebrow">{eyebrow}</span>
                <span className="t-heading">{title}</span>
                <span className="t-body c-muted">{body}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="s-sec">
        <div className="s-wrap s-split">
          <div className="ui-col" style={{ gap: 16 }}>
            <span className="s-eyebrow">Two minutes to a map</span>
            <h2 className="s-h2">Point it at your code folder. That’s the setup.</h2>
            <p className="s-lead">
              It reads the files you already have: package.json, .env files, Prisma schemas, Vercel and Wrangler config. Values travel once over HTTPS and are encrypted as they arrive.
            </p>
          </div>
          <pre className="dt-term" style={{ fontSize: 14, lineHeight: "22px" }}>
            <span className="p">$</span> dt scan ~/code{"\n"}
            <span className="d">Scanning into Personal on https://devtower.app</span>{"\n"}
            <span className="d">~/code · 3 projects</span>{"\n\n"}
            <span className="ok">✓</span> shop-api    Next.js · vercel · 2 resources · 9 env values → vault{"\n"}
            <span className="warn">!</span>   Unprotected .env file detected: missing .env rule in .gitignore.{"\n"}
            <span className="ok">✓</span> blog-cms    Astro · cloudflare · 1 resource · 4 env values → vault{"\n"}
            <span className="ok">✓</span> portfolio   Next.js · vercel · 1 resource · 3 env values → vault{"\n\n"}
            <span className="warn">!</span> <span className="err">SHARED</span> neon host ep-quiet-lake-42  used by blog-cms, portfolio
          </pre>
        </div>
      </section>

      <section className="s-sec">
        <div className="s-wrap s-split">
          <div className="ui-col" style={{ gap: 16 }}>
            <span className="s-eyebrow">Built to be trusted</span>
            <h2 className="s-h2">Secrets stay masked until you prove it’s you.</h2>
            <p className="s-lead">
              Values are encrypted at rest with AES-256-GCM. Revealing one asks for your Passkey or 2FA every time, and the AI assistant only ever sees redactions.
            </p>
            <Link href="/security">How we protect your data →</Link>
          </div>
          <div className="s-card" style={{ gap: 14 }}>
            <div className="ui-row">
              <span className="dt-secret-value" style={{ flex: 1 }}>DATABASE_URL ••••••••••••</span>
              <span className="dt-badge dt-badge-vault">STEP-UP</span>
            </div>
            <div className="ui-row">
              <span className="dt-redact">[REDACTED:STRIPE_SECRET_KEY]</span>
              <span className="t-sm c-muted">what the AI sees</span>
            </div>
            <div className="ui-row">
              <span className="dt-badge dt-badge-ok">AAL2</span>
              <span className="t-sm c-muted">Passkey + 2FA on every account</span>
            </div>
          </div>
        </div>
      </section>

      <section className="s-sec">
        <div className="s-wrap ui-col" style={{ gap: 20, alignItems: "center", textAlign: "center" }}>
          <Logo size={56} />
          <h2 className="s-h2">Know your stack by tonight.</h2>
          <div className="ui-row ui-wrap" style={{ gap: 12, justifyContent: "center" }}>
            <Link className="dt-btn dt-btn-primary dt-btn-touch" href="/sign-in" style={{ padding: "0 22px" }}>Start free</Link>
            <Link className="dt-btn dt-btn-touch" href="/pricing" style={{ padding: "0 22px" }}>See pricing</Link>
          </div>
        </div>
      </section>
    </>
  );
}
