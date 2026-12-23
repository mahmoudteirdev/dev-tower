import type { Metadata } from "next";
import Link from "next/link";
import { CommandCenterView } from "@/components/CommandCenterView";
import { PLANS } from "@/lib/plans";
import { DEMO_COMMAND_CENTER } from "@/lib/site-demo";

export const metadata: Metadata = {
  title: "Dev Tower · Every database, accounted for",
  description: "Dev Tower maps your apps to their hosting and databases, catches .env drift and leaks, and keeps encrypted backups you can restore.",
};

const QUESTIONS = [
  ["Which database is this app using?", "dt scan reads your repos and maps every project to its hosting, databases and services. Two projects on one database stand out before a migration breaks both."],
  ["Why does production behave differently?", "Local, preview and production sit side by side, masked, with the keys that differ marked."],
  ["Did I just commit a key?", "A pre-commit hook blocks it. If one already got out, you replace it step by step, and keys that can be tested are checked to be dead."],
  ["Do my backups even work?", "Run a restore drill: it loads the backup into a scratch database and tells you. Backups are encrypted, and your Recovery Kit opens them without us."],
  ["Can I ask an AI about my stack?", "Copilot uses your own Claude, Gemini or OpenAI key, and every vault value is replaced before a request leaves. Agents get names and statuses over MCP, read-only."],
  ["What if I’m away from my desk?", "Alerts, leak response and the vault are on your phone, behind Face ID."],
] as const;

export default function LandingPage() {
  return (
    <div className="s-wrap s-page">
      <section className="ui-col" style={{ gap: 32 }}>
        <h1 className="s-h1">Every database behind your side projects, accounted for.</h1>
        <div className="ui-row ui-wrap" style={{ gap: "12px 20px" }}>
          <Link className="dt-btn dt-btn-primary dt-btn-touch" href="/sign-in">Start free</Link>
          <span>Free for {PLANS.HOBBY.projects} projects. <Link href="/pricing">See pricing</Link></span>
        </div>
        <div className="s-board" role="img" aria-label="The Dev Tower Command Center with six example projects: a leak, a shared database host, drift and a failed backup.">
          <div className="ui-content" inert>
            <CommandCenterView ws={DEMO_COMMAND_CENTER} viewer={false} scan="dt scan ~/code" />
          </div>
        </div>
      </section>

      <dl className="s-topics">
        {QUESTIONS.map(([q, a]) => (
          <div key={q} className="s-topic">
            <dt className="t-heading">{q}</dt>
            <dd className="s-text">{a}</dd>
          </div>
        ))}
      </dl>

      <section className="s-topic">
        <h2 className="t-title">Secrets stay masked until you prove it’s you</h2>
        <div>
          <p className="s-text">
            Nothing opens without a Passkey and 2FA. Values are encrypted with AES-256-GCM, and showing one or restoring data asks again, every time.
          </p>
          <Link href="/security">Who can decrypt what, and when</Link>
        </div>
      </section>

      <section className="ui-col" style={{ gap: 24 }}>
        <h2 className="t-title">Setup is pointing it at your code folder</h2>
        <p className="s-text">
          It reads the files you already have: package.json, .env files, Prisma schemas, Vercel and Wrangler config. Values travel once over HTTPS and are encrypted as they arrive.
        </p>
        <pre className="dt-term" tabIndex={0} aria-label="Example output of dt scan">
          <span className="p">$</span> dt scan ~/code{"\n"}
          <span className="d">Scanning into Personal on https://dev-tower.vercel.app</span>{"\n"}
          <span className="d">~/code · 3 projects</span>{"\n\n"}
          <span className="ok">✓</span> shop-api    Next.js · vercel · 2 resources · 9 env values → vault{"\n"}
          <span className="warn">!</span>   Unprotected .env file detected: missing .env rule in .gitignore.{"\n"}
          <span className="ok">✓</span> blog-cms    Astro · cloudflare · 1 resource · 4 env values → vault{"\n"}
          <span className="ok">✓</span> portfolio   Next.js · vercel · 1 resource · 3 env values → vault{"\n\n"}
          <span className="warn">!</span> <span className="err">SHARED</span> neon host ep-quiet-lake-42  used by blog-cms, portfolio
        </pre>
        <Link className="dt-btn dt-btn-touch" href="/sign-in" style={{ alignSelf: "flex-start" }}>Start free</Link>
      </section>
    </div>
  );
}
