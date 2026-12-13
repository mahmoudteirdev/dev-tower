"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Badge, Button } from "@/components/ui";

export type Tab = "Upcoming" | "Active" | "Resolved" | "Rules";

export interface AlertItem {
  key: string;
  when: string;
  unit: string;
  kind: string;
  subject: string;
  title: string;
  why: string;
  cta: { label: string; href: string } | null;
  tone: "danger" | "warn" | "ok" | "";
  snoozable: boolean;
}

interface Props {
  initialTab: Tab;
  checked: string;
  upcoming: AlertItem[];
  active: AlertItem[];
  snoozed: (AlertItem & { until: string })[];
  resolved: AlertItem[];
}

// Only what Dev Tower checks today. Phone and email aren't set up yet.
const RULES = [
  ["Leaked .env files", "As soon as a scan finds one"],
  ["Shared database hosts", "As soon as two projects share one"],
  ["Backups", "A run fails, or 48 hours pass without one"],
  ["Monthly budget", "When the projected month passes it"],
  ["Certificates, domains and free tiers", "30 days before they expire or renew"],
  ["Device tokens", "30 days before expiry"],
  ["Recovery Kit check", "Every 90 days, 14 days ahead"],
];

const COLOR = { danger: "var(--danger)", warn: "var(--warn)", ok: "var(--ok)", "": undefined };

export function AlertsView({ initialTab, checked, upcoming, active, snoozed, resolved }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [menu, setMenu] = useState<string | null>(null);
  const [error, setError] = useState("");

  const lists: Record<Exclude<Tab, "Rules">, AlertItem[]> = { Upcoming: upcoming, Active: active, Resolved: resolved };
  const items = tab === "Rules" ? [] : lists[tab];
  const sleeping = snoozed.filter((s) => (tab === "Upcoming" ? s.unit : tab === "Active" ? !s.unit : false));

  function pick(t: Tab) {
    setTab(t);
    setMenu(null);
    window.history.replaceState(null, "", `/alerts?tab=${t.toLowerCase()}`);
  }

  async function snooze(key: string, days: 0 | 1 | 7) {
    setError("");
    setMenu(null);
    const res = await fetch("/api/alerts/snooze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key, days }),
    });
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't change the snooze.");
    router.refresh();
  }

  return (
    <>
      <div className="ui-col" style={{ gap: 2 }}>
        <h1 className="t-title">Alerts</h1>
        <span className="t-sm c-muted">Warned before it breaks, not after. Checked each time you open Dev Tower · last check {checked} UTC.</span>
      </div>

      <div className="ui-tabs" role="tablist" aria-label="Alerts">
        {(["Upcoming", "Active", "Resolved", "Rules"] as const).map((t) => (
          <button key={t} type="button" role="tab" className={tab === t ? "ui-tab is-active" : "ui-tab"} aria-selected={tab === t} onClick={() => pick(t)}>
            {t} {t !== "Rules" && <span className="t-codesm c-muted">{lists[t].length}</span>}
          </button>
        ))}
      </div>

      {error && <Alert tone="danger" title="Couldn't snooze" body={`${error} Reload the page and try again.`} />}

      {tab === "Rules" ? (
        <>
          <section className="dt-panel">
            <div className="ui-scroll">
              <table className="ui-table">
                <thead>
                  <tr><th>Watch</th><th>Warn me</th><th>Web</th><th>Phone</th><th>Email</th></tr>
                </thead>
                <tbody>
                  {RULES.map(([what, when]) => (
                    <tr key={what}>
                      <td className="t-sub">{what}</td>
                      <td className="t-sm">{when}</td>
                      <td><span className="c-ok" aria-label="On">●</span></td>
                      <td title="Phone alerts arrive with the mobile app"><span aria-label="Not set up">—</span></td>
                      <td title="Email alerts need an email provider"><span aria-label="Not set up">—</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <span className="t-sm c-muted">Leaks and shared hosts always show; they can&apos;t be muted.</span>
        </>
      ) : (
        <div className="ui-col" role="tabpanel" aria-label={tab} style={{ gap: 10 }}>
          {items.map((a) => (
            <div
              key={a.key}
              className="ui-card dt-alert-row"
              style={{ borderColor: a.tone === "danger" ? "var(--danger)" : undefined }}
            >
              <div className="ui-col" style={{ gap: 2 }}>
                <span className="t-metric" style={{ fontSize: 22, lineHeight: "26px", color: COLOR[a.tone] }}>{a.when}</span>
                <span className="t-label c-muted">{a.unit}</span>
              </div>
              <div className="ui-col" style={{ gap: 4, minWidth: 0 }}>
                <div className="ui-row ui-wrap">
                  <Badge tone="plain">{a.kind}</Badge>
                  {a.subject && <code className="dt-code">{a.subject}</code>}
                  <span className="t-sub">{a.title}</span>
                </div>
                <span className="t-sm c-muted">{a.why}</span>
              </div>
              <div className="ui-row">
                {tab === "Resolved" ? (
                  <Badge tone="ok">RESOLVED</Badge>
                ) : menu === a.key ? (
                  <span className="ui-row" role="group" aria-label={`Snooze ${a.title}`}>
                    <Button size="sm" onClick={() => snooze(a.key, 1)}>1 day</Button>
                    <Button size="sm" onClick={() => snooze(a.key, 7)}>7 days</Button>
                    <Button size="sm" variant="ghost" onClick={() => setMenu(null)}>Cancel</Button>
                  </span>
                ) : (
                  <>
                    {a.cta && <Link className="dt-btn dt-btn-sm" href={a.cta.href}>{a.cta.label}</Link>}
                    {a.snoozable ? (
                      <Button size="sm" variant="ghost" onClick={() => setMenu(a.key)}>Snooze</Button>
                    ) : (
                      <span className="t-sm c-muted" title="Leaks and shared hosts can't be muted">Can&apos;t snooze</span>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}

          {items.length === 0 && (
            <div className="ui-col" style={{ alignItems: "center", padding: 40, textAlign: "center" }}>
              <span className="t-sub">{tab === "Active" ? "Nothing needs you right now" : "Nothing here"}</span>
              <span className="t-sm c-muted">
                {tab === "Upcoming" ? "You're clear for the next 30 days." : tab === "Active" ? `Last checked at ${checked} UTC.` : "Nothing was resolved in the last 30 days."}
              </span>
            </div>
          )}

          {sleeping.length > 0 && (
            <section className="ui-col" style={{ gap: 8, marginTop: 8 }} aria-label="Snoozed">
              <span className="t-label c-muted">SNOOZED</span>
              {sleeping.map((a) => (
                <div key={a.key} className="ui-row ui-card" style={{ padding: "8px 12px" }}>
                  <Badge tone="plain">{a.kind}</Badge>
                  <span className="t-sm ui-truncate" title={a.title}>{a.title}</span>
                  <span className="t-codesm c-muted" style={{ marginLeft: "auto", whiteSpace: "nowrap" }}>until {a.until} UTC</span>
                  <Button size="sm" variant="ghost" onClick={() => snooze(a.key, 0)}>Wake</Button>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </>
  );
}
