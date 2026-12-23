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

/** The planes a plan has room for. A plan without a limit shows a row that fades out. */
function Planes({ room }: { room: number | null }) {
  return (
    <div className={room ? "p-planes" : "p-planes is-open"} aria-hidden>
      {Array.from({ length: room ?? 7 }, (_, i) => (
        <svg key={i} viewBox="-27 -19 54 26"><path d="M-26-3 0-7 26-3 3 4H-3ZM-1.4-5 0-18 1.4-5Z" /></svg>
      ))}
    </div>
  );
}

export default function PricingPage() {
  return (
    <>
      <section className="s-night">
        <div className="s-wrap">
          <h1 className="s-h1">
            Free for {PLANS.HOBBY.projects} projects, {dollars(PLANS.PRO.priceCents)}&nbsp;a&nbsp;month for unlimited
          </h1>
        </div>
      </section>

      <div className="s-wrap s-page">
        <section className="p-plans ui-col" style={{ gap: 32 }}>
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
                      <td role="cell"><span className="p-price">{price(id)}</span></td>
                      <td role="cell" data-label="Projects"><Planes room={p.projects} />{p.projects ?? "Unlimited"}</td>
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

        <section className="s-aside">
          <h2 className="s-h2">Before you start</h2>
          <dl>
            {FAQ.map(([q, a]) => (
              <div key={q}>
                <dt className="s-h3">{q}</dt>
                <dd className="s-text">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </>
  );
}
