import type { Metadata } from "next";
import Link from "next/link";
import { PLAN_ORDER, PLANS, SEAT_CENTS, TRIAL_DAYS } from "@/lib/plans";

export const metadata: Metadata = { title: "Pricing · Dev Tower" };

const dollars = (cents: number) => `$${cents / 100}`;

/** Prices and limits come from lib/plans.ts, the same table billing enforces. */
const PLAN_COPY = {
  HOBBY: { tagline: "For a few side projects", cta: "Start free", per: "forever" },
  PRO: { tagline: "For the developer with a dozen apps", cta: `Start ${TRIAL_DAYS}-day trial`, per: "per month" },
  STUDIO: { tagline: "For freelancers with clients", cta: `Start ${TRIAL_DAYS}-day trial`, per: "per month" },
} as const;

function features(id: (typeof PLAN_ORDER)[number]) {
  const p = PLANS[id];
  return [
    p.projects === null ? "Unlimited projects" : `${p.projects} projects`,
    p.seats === 1 ? "1 seat" : `${p.seats} seats, then ${dollars(SEAT_CENTS)} per extra seat`,
    p.clientWorkspaces ? "A separate workspace for each client" : null,
    "Map, env drift and leak response",
    "Encrypted backups and restore drills",
    "Phone app, dt CLI, Copilot and MCP",
  ].filter((f): f is string => !!f);
}

const FAQ = [
  [
    "Can Dev Tower see my secrets?",
    "Values are encrypted at rest with a key held by our server. They stay out of logs, AI prompts and MCP, and are shown only to you after your Passkey or 2FA. Every reveal lands in your audit log. The Security page has the details.",
  ],
  [
    "What happens if Dev Tower shuts down?",
    "Backups are ordinary encrypted files, written to a folder, an S3 bucket or Google Drive. Any copy of one opens with your Recovery Kit and dt restore --kit, without our servers.",
  ],
  ["Do I need a credit card?", "No. Hobby is free, and trials don’t ask for one. When a trial ends without a card, you’re back on Hobby."],
  [
    "Which providers are supported?",
    "dt scan recognises Vercel and Cloudflare hosting, Neon, Supabase and any Postgres, plus Upstash, Redis, MySQL, SQLite and S3. Backups and restore drills work with Postgres.",
  ],
  ["Is the AI assistant extra?", "No. You bring your own Claude, Gemini or OpenAI key and pay them directly."],
] as const;

export default function PricingPage() {
  return (
    <>
      <section style={{ padding: "72px 0 40px" }}>
        <div className="s-wrap ui-col" style={{ gap: 16, alignItems: "flex-start" }}>
          <span className="s-eyebrow">Pricing</span>
          <h1 className="s-h1">Priced per developer, not per secret.</h1>
          <p className="s-lead">
            Every plan has every feature, including the full security gate, encryption and step-up. You pay for projects, seats and client workspaces, never for safety.
          </p>
        </div>
      </section>
      <section style={{ paddingBottom: 72 }}>
        <div className="s-wrap s-grid3">
          {PLAN_ORDER.map((id) => {
            const p = PLANS[id];
            const copy = PLAN_COPY[id];
            const featured = id === "PRO";
            return (
              <div key={id} className={featured ? "s-card is-featured" : "s-card"} style={{ gap: 16 }}>
                <div className="ui-row" style={{ justifyContent: "space-between" }}>
                  <h2 className="t-heading" style={{ margin: 0 }}>{p.name}</h2>
                  {featured && <span className="dt-badge dt-badge-beacon">RECOMMENDED</span>}
                </div>
                <span className="t-sm c-muted">{copy.tagline}</span>
                <div className="ui-row" style={{ gap: 8, alignItems: "baseline" }}>
                  <span className="s-h2">{dollars(p.priceCents)}</span>
                  <span className="t-sm c-muted">{copy.per}</span>
                </div>
                <Link className={featured ? "dt-btn dt-btn-primary dt-btn-touch" : "dt-btn dt-btn-touch"} href="/sign-in">
                  {copy.cta}
                </Link>
                <ul className="s-list">
                  {features(id).map((f) => (
                    <li key={f}>
                      <span className="c-ok" aria-hidden>✓</span>
                      <span className="t-sm">{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>
      <section className="s-sec">
        <div className="s-wrap ui-col" style={{ gap: 24 }}>
          <div className="ui-col" style={{ gap: 12 }}>
            <span className="s-eyebrow">Questions</span>
            <h2 className="s-h2">Anything else, ask us.</h2>
          </div>
          <div className="s-faq" style={{ maxWidth: 760 }}>
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
