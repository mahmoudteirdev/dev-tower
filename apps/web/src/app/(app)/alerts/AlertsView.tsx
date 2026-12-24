"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useOptimistic, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { plural } from "@/components/project-issues";
import { Alert, Button, Strip, StripList } from "@/components/ui";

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

// Only what Dev Tower checks today: what, when, and where it shows (lib/push.ts decides what reaches a phone).
const RULES = [
  ["Leaked .env files", "As soon as a scan finds one", "Web, paired phones"],
  ["Shared database hosts", "As soon as two projects share one", "Web, paired phones"],
  ["Failed backups", "As soon as a run fails or misses a destination", "Web, paired phones"],
  ["Missing backups", "When 48 hours pass without one", "Web"],
  ["Monthly budget", "When the projected month passes it", "Web"],
  ["Certificates, domains and free tiers", "30 days before they expire or renew", "Web"],
  ["Device tokens", "30 days before expiry", "Web"],
  ["Recovery Kit check", "Every 90 days, 14 days ahead", "Web"],
];

/** Filled red is for a leak or something already expired; the rest is tinted. */
function stripTone(a: AlertItem) {
  if (a.tone === "danger") return a.kind === "Leak" || (a.unit && a.when === "0") ? "danger" : "danger-soft";
  return a.tone === "warn" ? "warn" : undefined;
}

type Lists = Pick<Props, "upcoming" | "active" | "snoozed">;
const URGENCY = ["danger", "warn", ""];

/** The lists as they'll be once this snooze (or wake, with 0 days) is saved. */
function afterSnooze(lists: Lists, { key, days }: { key: string; days: number }): Lists {
  const found = [...lists.upcoming, ...lists.active, ...lists.snoozed].find((a) => a.key === key);
  if (!found) return lists;
  const without = <T extends AlertItem>(list: T[]) => list.filter((a) => a.key !== key);
  const next = { upcoming: without(lists.upcoming), active: without(lists.active), snoozed: without(lists.snoozed) };
  if (days) {
    const until = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 16).replace("T", " ");
    next.snoozed = [...next.snoozed, { ...found, until }];
  } else if (found.unit) {
    next.upcoming = [...next.upcoming, found].sort((a, b) => Number(a.when) - Number(b.when));
  } else {
    next.active = [...next.active, found].sort((a, b) => URGENCY.indexOf(a.tone) - URGENCY.indexOf(b.tone));
  }
  return next;
}

export function AlertsView({ initialTab, checked, resolved, ...saved }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [menu, setMenu] = useState<string | null>(null);
  const [error, setError] = useState("");
  // Moves the alert at once; it goes back if the server refuses.
  const [{ upcoming, active, snoozed }, showSnooze] = useOptimistic<Lists, { key: string; days: number }>(saved, afterSnooze);

  const lists: Record<Exclude<Tab, "Rules">, AlertItem[]> = { Upcoming: upcoming, Active: active, Resolved: resolved };
  const items = tab === "Rules" ? [] : lists[tab];
  const sleeping = snoozed.filter((s) => (tab === "Upcoming" ? s.unit : tab === "Active" ? !s.unit : false));

  function pick(t: Tab) {
    setTab(t);
    setMenu(null);
    window.history.replaceState(null, "", `/alerts?tab=${t.toLowerCase()}`);
  }

  function snooze(key: string, days: 0 | 1 | 7) {
    setError("");
    setMenu(null);
    startTransition(async () => {
      showSnooze({ key, days });
      const res = await fetch("/api/alerts/snooze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, days }),
      }).catch(() => null);
      if (!res?.ok) return setError(((await res?.json().catch(() => ({}))) as { error?: string } | undefined)?.error ?? "Couldn't change the snooze.");
      startTransition(() => router.refresh());
    });
  }

  return (
    <>
      <PageHeader
        title={active.length ? `${plural(active.length, "alert")} ${active.length === 1 ? "needs" : "need"} you` : "Nothing needs you right now"}
        subtitle={`Checked each time you open Dev Tower, last at ${checked} UTC.`}
      />

      <div className="ui-tabs" role="tablist" aria-label="Alerts">
        {(["Upcoming", "Active", "Resolved", "Rules"] as const).map((t) => (
          <button key={t} type="button" role="tab" className={tab === t ? "ui-tab is-active" : "ui-tab"} aria-selected={tab === t} onClick={() => pick(t)}>
            {t} {t !== "Rules" && <span className="c-muted" style={{ marginLeft: 4 }}>{lists[t].length}</span>}
          </button>
        ))}
      </div>

      {error && <Alert tone="danger" title="Couldn't snooze" body={`${error} Reload the page and try again.`} />}

      {tab === "Rules" ? (
        <>
          <div className="ui-scroll">
            <table className="ui-table is-strips" role="table" aria-label="Rules">
              <thead role="rowgroup">
                <tr role="row"><th role="columnheader">Watch</th><th role="columnheader">Warn me</th><th role="columnheader">Where</th></tr>
              </thead>
              <tbody role="rowgroup">
                {RULES.map(([what, when, where]) => (
                  <tr key={what} role="row">
                    <td role="cell" className="strip-name">{what}</td>
                    <td role="cell">{when}</td>
                    <td role="cell" className="c-muted">{where}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <span className="t-sm c-muted">Leaks and shared hosts always show; they can&apos;t be muted. Email alerts aren&apos;t set up yet.</span>
        </>
      ) : (
        <div className="ui-col" role="tabpanel" aria-label={tab} style={{ gap: 12 }}>
          <StripList
            label={tab}
            columns={tab === "Active" ? "minmax(0, 1fr) minmax(0, 2fr) 216px" : "88px minmax(0, 1fr) minmax(0, 2fr) 216px"}
            narrow="minmax(0, 1fr)"
          >
            {items.map((a) => (
              <Strip key={a.key} tone={stripTone(a)}>
                {tab !== "Active" && <span className="strip-name">{a.when} {a.unit}</span>}
                <div className="ui-col" style={{ gap: 0 }}>
                  <span className={tab === "Active" ? "strip-name" : "t-sub"} style={{ overflowWrap: "anywhere" }}>{a.subject || a.kind}</span>
                  {a.subject && <span className="t-sm c-muted">{a.kind}</span>}
                </div>
                <div className="ui-col" style={{ gap: 0 }}>
                  <span className="t-sub">{a.title}</span>
                  <span className="t-sm c-muted">{a.why}</span>
                </div>
                {tab === "Resolved" ? (
                  <span />
                ) : menu === a.key ? (
                  <span className="ui-row strip-end" role="group" aria-label={`Snooze ${a.title}`}>
                    <Button size="sm" onClick={() => snooze(a.key, 1)}>1 day</Button>
                    <Button size="sm" onClick={() => snooze(a.key, 7)}>7 days</Button>
                    <Button size="sm" variant="ghost" onClick={() => setMenu(null)}>Cancel</Button>
                  </span>
                ) : (
                  <span className="ui-row strip-end">
                    {a.snoozable && <Button size="sm" variant="ghost" onClick={() => setMenu(a.key)}>Snooze</Button>}
                    {a.cta && <Link className="dt-btn dt-btn-sm" href={a.cta.href}>{a.cta.label}</Link>}
                  </span>
                )}
              </Strip>
            ))}
          </StripList>
          {tab !== "Resolved" && items.some((a) => !a.snoozable) && <span className="t-sm c-muted">Leaks and shared hosts can&apos;t be snoozed.</span>}

          {items.length === 0 && (
            <div className="ui-col" style={{ gap: 2 }}>
              <span className="t-sub">{tab === "Active" ? "No open alerts" : "Nothing here"}</span>
              <span className="t-sm c-muted">
                {tab === "Upcoming" ? "You're clear for the next 30 days." : tab === "Active" ? `Last checked at ${checked} UTC.` : "Nothing was resolved in the last 30 days."}
              </span>
            </div>
          )}

          {sleeping.length > 0 && (
            <section className="ui-col" style={{ gap: 12, marginTop: 12 }}>
              <h2 className="t-heading">Snoozed</h2>
              <StripList label="Snoozed" columns="minmax(0, 1fr) minmax(0, 2fr) 208px 72px" narrow="minmax(0, 1fr)">
                {sleeping.map((a) => (
                  <Strip key={a.key}>
                    <span className="strip-name">{a.subject || a.kind}</span>
                    <span>{a.title}</span>
                    <span className="c-muted">until {a.until} UTC</span>
                    <span><Button size="sm" variant="ghost" onClick={() => snooze(a.key, 0)} aria-label={`Wake ${a.title}`}>Wake</Button></span>
                  </Strip>
                ))}
              </StripList>
            </section>
          )}
        </div>
      )}
    </>
  );
}
