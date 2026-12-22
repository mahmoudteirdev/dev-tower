import type { Metadata } from "next";
import Link from "next/link";
import { PLAN_ORDER, PLANS, SEAT_CENTS, TRIAL_DAYS } from "@/lib/plans";

export const metadata: Metadata = { title: "Pricing · Dev Tower" };

const dollars = (cents: number) => `$${cents / 100}`;

/** Prices and limits come from lib/plans.ts, the same table billing enforces. */
const price = (id: (typeof PLAN_ORDER)[number]) => (PLANS[id].priceCents ? `${dollars(PLANS[id].priceCents)} a month` : "Free");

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
    <div className="s-wrap s-page">
      <section className="ui-col" style={{ gap: 32 }}>
        <h1 className="s-h1">
          Free for {PLANS.HOBBY.projects} projects, {dollars(PLANS.PRO.priceCents)}&nbsp;a&nbsp;month for unlimited
        </h1>
        <div className="ui-scroll" style={{ paddingLeft: 0 }}>
          <table className="ui-table is-strips" role="table" aria-label="Plans">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader">Plan</th>
                <th role="columnheader">Price</th>
                <th role="columnheader">Projects</th>
                <th role="columnheader">Seats</th>
                <th role="columnheader">Client workspaces</th>
                <th role="columnheader"><span className="ui-sr-only">Start</span></th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {PLAN_ORDER.map((id) => {
                const p = PLANS[id];
                return (
                  <tr role="row" key={id}>
                    <th role="rowheader" scope="row"><span className="strip-name">{p.name}</span></th>
                    <td role="cell">{price(id)}</td>
                    <td role="cell" data-label="Projects">{p.projects ?? "Unlimited"}</td>
                    <td role="cell" data-label="Seats">{p.seats === 1 ? "1" : `${p.seats}, then ${dollars(SEAT_CENTS)} each`}</td>
                    <td role="cell" data-label="Client workspaces">{p.clientWorkspaces ? "One per client" : "No"}</td>
                    <td role="cell">
                      <div className="ui-row ui-cell-end"><Link className={id === "PRO" ? "dt-btn dt-btn-primary" : "dt-btn"} href="/sign-in" aria-label={`${p.priceCents ? `Start ${TRIAL_DAYS}-day trial` : "Start free"}, ${p.name}`}>
                        {p.priceCents ? `Start ${TRIAL_DAYS}-day trial` : "Start free"}
                      </Link></div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="s-text">
          Every plan has every feature: the map, env drift, leak response, encrypted backups and restore drills, the phone app, the dt CLI, Copilot and MCP, all behind the same Passkey and 2FA.
        </p>
      </section>

      <section className="ui-col" style={{ gap: 40 }}>
        <h2 className="t-title">Before you start</h2>
        <dl className="s-topics">
          {FAQ.map(([q, a]) => (
            <div key={q} className="s-topic">
              <dt className="t-sub">{q}</dt>
              <dd className="s-text">{a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
