import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { Strip, StripList } from "@/components/ui/Strip";
import { PLANS } from "@/lib/plans";
import "./home.css";

export const metadata: Metadata = {
  title: "Dev Tower · Every side project in one place",
  description: "Dev Tower maps your apps to their hosting and databases, catches .env drift and leaks, and keeps encrypted backups you can restore.",
};

/** Made-up projects: the page shows what the product does, not anyone's data. */
const PLANES = [
  { name: "shop-api", says: "key leaked", tone: "danger", x: 90, y: 214, size: 1.25 },
  { name: "blog-cms", says: "shared database", tone: "warn", x: 468, y: 318, size: 0.85 },
  { name: "invoice-tool", says: "healthy", tone: "ok", x: 24, y: 366, size: 1 },
  { name: "portfolio", says: "backup restored", tone: "ok", x: 172, y: 452, size: 0.75 },
] as const;

function Plane() {
  return (
    <svg className="h-plane-body" width="60" height="30" viewBox="-30 -20 60 30" aria-hidden>
      <path d="M-26-3 0-7 26-3 3 4H-3ZM-1.4-5 0-18 1.4-5Z" fill="#0b161a" />
      <circle cy="1" r="2.6" fill="#fff" />
    </svg>
  );
}

export default function HomePage() {
  return (
    <>
      <section className="h-hero">
        <div className="s-wrap">
          <h1 className="h-title">Everything you launched is still in the air</h1>
          <p className="h-intro">
            Dev Tower keeps track of every side project: which database it uses, which key leaked, and whether its backup can really be restored.
          </p>
          <div className="ui-row ui-wrap" style={{ gap: 12 }}>
            <Link className="dt-btn dt-btn-primary h-btn" href="/sign-in">Start free</Link>
            <Link className="dt-btn h-btn" href="/docs">Read the quickstart</Link>
          </div>
        </div>
        <div className="h-ground" aria-hidden><div className="h-lights" /></div>
        <div className="h-scene">
          <div className="h-tower" aria-hidden><i className="h-beam" /><i className="h-beacon" /></div>
          <ul aria-label="Example projects">
            {PLANES.map((p) => (
              <li key={p.name} className={`h-plane is-${p.tone}`} style={{ "--x": `${p.x}px`, "--y": `${p.y}px`, "--size": p.size } as CSSProperties}>
                <Plane />
                <span className="h-tag"><b>{p.name}</b> {p.says}</span>
              </li>
            ))}
          </ul>
        </div>
        <label className="h-pause"><input type="checkbox" /> Pause motion</label>
      </section>

      <div className="s-wrap h-sections">
        <section className="h-split">
          <div>
            <h2 className="s-h2">The one in trouble comes first</h2>
            <p className="h-text">Every project is a strip, like the ones controllers keep for each flight. One that needs you slides out of line, takes colour and says why.</p>
          </div>
          <StripList label="Example projects and what they need" columns="minmax(110px, 1fr) minmax(0, 2.4fr) 96px">
            <Strip tone="danger">
              <span className="strip-name">shop-api</span>
              <span><code className="dt-code">.env</code> isn’t in <code className="dt-code">.gitignore</code></span>
              <b className="strip-end">Leak</b>
            </Strip>
            <Strip tone="warn">
              <span className="strip-name">status-bot</span>
              <span>2 keys aren’t the same in production</span>
              <b className="strip-end">Drift</b>
            </Strip>
            <Strip>
              <span className="strip-name">invoice-tool</span>
              <span>Cloudflare, Supabase, Stripe</span>
              <span className="strip-end c-ok">Healthy</span>
            </Strip>
            <Strip>
              <span className="strip-name">recipes-app</span>
              <span>Vercel, Neon</span>
              <span className="strip-end c-ok">Healthy</span>
            </Strip>
          </StripList>
        </section>

        <section className="h-split is-flipped">
          <svg className="h-radar" viewBox="0 0 460 460" role="img" aria-label="A radar screen: blog-cms and portfolio both connect to one Neon database, shop-api has its own.">
            <circle cx="230" cy="230" r="228" fill="#0d1f25" />
            
            <g fill="none" stroke="#8ed6a3">
              <g opacity=".3"><circle cx="230" cy="230" r="76" /><circle cx="230" cy="230" r="152" /><circle cx="230" cy="230" r="226" /><path d="M4 230h452M230 4v452" /></g>
            </g>
            <g className="h-sweep"><path d="M230 230 70 70A226 226 0 0 1 230 4Z" fill="#8ed6a3" opacity=".13" /><path d="M230 230V4" stroke="#8ed6a3" strokeWidth="2" /></g>
            <path className="h-shared" pathLength={1} d="M118 176 214 268 344 200" fill="none" stroke="#f0cd6a" strokeWidth="4" />
            <path d="M336 352 226 382" fill="none" stroke="#8ed6a3" strokeWidth="2" opacity=".7" />
            <path d="M214 254 228 268 214 282 200 268ZM226 370l12 12-12 12-12-12Z" fill="#edf3f2" />
            <g fill="#f0cd6a"><circle className="h-blip" style={{ animationDelay: "-1290ms" }} cx="118" cy="176" r="9" /><circle className="h-blip" style={{ animationDelay: "-5700ms" }} cx="344" cy="200" r="9" /></g>
            <circle className="h-blip" style={{ animationDelay: "-4420ms" }} cx="336" cy="352" r="8" fill="#8ed6a3" />
            <g fontSize="19" fontWeight="600">
              <g fill="#f0cd6a"><text x="76" y="154">blog-cms</text><text x="306" y="178">portfolio</text></g>
              <text x="166" y="312" fill="#edf3f2">One Neon host</text>
              <text x="300" y="384" fill="#8ed6a3">shop-api</text>
            </g>
          </svg>
          <div>
            <h2 className="s-h2">Two apps, one database</h2>
            <p className="h-text">You reused a connection string a year ago and forgot. Dev Tower finds projects that point at the same host, before a migration in one breaks the other.</p>
          </div>
        </section>

        <section className="h-split">
          <div>
            <h2 className="s-h2">Did I just commit a key?</h2>
            <p className="h-text">A pre-commit hook stops env files and your real vault values. If one already got out, you work through it:</p>
            <ol className="h-steps">
              <li>Replace the key at its provider.</li>
              <li>Paste the new value once. Every environment that held the leaked one gets it.</li>
              <li>Dev Tower tries the leaked key, to prove it’s dead. Stripe, OpenAI, Resend and Postgres are tested; for others you confirm.</li>
            </ol>
          </div>
          <pre className="dt-term h-term" tabIndex={0} aria-label="Example of a blocked commit">
            <span className="p">$</span> git commit -m &quot;Add checkout&quot;{"\n"}
            <span className="err">✕ dt guard blocked this commit</span>{"\n"}
            {"  "}<b>src/checkout.ts:12</b>{"\n"}
            {"    "}matches STRIPE_SECRET_KEY <span className="d">[REDACTED]</span>{"\n"}
            {"    "}(production · shop-api){"\n\n"}
            {"  "}Fix:  <b>dt guard fix</b>
          </pre>
        </section>
      </div>

      <section className="h-landing">
        <div className="s-wrap">
          <h2 className="s-h2">A backup counts once it has landed</h2>
          <p className="h-text">
            A restore drill loads it into a scratch database and compares the row count of every table. The files are encrypted, and the 24 words of your Recovery Kit open them without Dev Tower. <Link href="/docs/recovery-kit">How the Recovery Kit works</Link>
          </p>
        </div>
        <div className="h-landing-scene">
          <div className="h-runway" aria-hidden />
          <div className="h-plane is-ok" style={{ "--size": 2.4 } as CSSProperties}>
            <Plane />
            <span className="h-tag"><b>Drill passed</b> 12 tables, 48,310 rows match</span>
          </div>
        </div>
      </section>

      <div className="s-wrap h-sections">
        <dl className="h-three">
          <div>
            <dt className="s-h3">Values that differ</dt>
            <dd className="h-text">Local, preview and production sit side by side, masked, with the keys that aren’t the same marked.</dd>
          </div>
          <div>
            <dt className="s-h3">Secrets that stay masked</dt>
            <dd className="h-text">Values are encrypted with AES-256-GCM. Showing one or restoring data asks for your Passkey or 2FA, every time. <Link href="/security">Who can decrypt what, and when</Link></dd>
          </div>
          <div>
            <dt className="s-h3">An AI that never sees them</dt>
            <dd className="h-text">Copilot uses your own Claude, Gemini or OpenAI key, and every vault value is replaced before a request leaves. Agents read names and statuses over MCP.</dd>
          </div>
        </dl>

        <section className="h-split">
          <div>
            <h2 className="s-h2">Point it at your code folder</h2>
            <p className="h-text">
              It reads the files you already have: package.json, .env files, Prisma schemas, Vercel and Wrangler config. Values travel once over HTTPS and are encrypted as they arrive.
            </p>
            <div className="ui-row ui-wrap" style={{ gap: "12px 20px", marginTop: 28 }}>
              <Link className="dt-btn dt-btn-primary h-btn" href="/sign-in">Start free</Link>
              <span>Free for {PLANS.HOBBY.projects} projects. <Link href="/pricing">See pricing</Link></span>
            </div>
          </div>
          <pre className="dt-term h-term" tabIndex={0} aria-label="Example output of dt scan">
            <span className="p">$</span> dt scan ~/code{"\n"}
            <span className="ok">✓</span> shop-api   Next.js · vercel · 9 env values → vault{"\n"}
            <span className="warn">!</span>   Unprotected .env file detected{"\n"}
            <span className="ok">✓</span> blog-cms   Astro · cloudflare · 4 env values → vault{"\n"}
            <span className="ok">✓</span> portfolio  Next.js · vercel · 3 env values → vault{"\n\n"}
            <span className="warn">!</span> <span className="err">SHARED</span> neon host ep-quiet-lake-42{"\n"}
            {"  "}used by blog-cms, portfolio
          </pre>
        </section>
      </div>
    </>
  );
}
