"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, Dialog, Field } from "@/components/ui";
import type { CostsSummary } from "@/lib/costs";

function money(cents: number, exact = false) {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: exact ? 2 : 0, maximumFractionDigits: exact ? 2 : 0 })}`;
}

export interface Tip {
  title: string;
  why: string;
  action: { label: string; href: string } | { label: string; provider: string };
}

interface Props {
  costs: CostsSummary;
  projects: { id: string; name: string }[];
  providers: string[];
  tips: Tip[];
}

export function CostsView({ costs, projects, providers, tips }: Props) {
  const router = useRouter();
  const [budget, setBudget] = useState(costs.budgetCents === null ? "" : String(costs.budgetCents / 100));
  const [saveState, setSaveState] = useState<"" | "saving" | "saved" | "error">("");
  // false = closed; a string = open, with that provider filled in.
  const [adding, setAdding] = useState<false | string>(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const saved = useRef(budget);

  // Budget updates the KPI and chart line as you type; it saves after a pause.
  useEffect(() => {
    if (budget === saved.current) return;
    const t = setTimeout(async () => {
      saved.current = budget;
      setSaveState("saving");
      const res = await fetch("/api/costs/budget", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ budget: budget ? Number(budget) : null }),
      });
      setSaveState(res.ok ? "saved" : "error");
      if (res.ok) router.refresh();
    }, 600);
    return () => clearTimeout(t);
  }, [budget, router]);

  async function remove(id: string) {
    const res = await fetch(`/api/costs?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setRemoving(null);
    if (res.ok) router.refresh();
  }

  const b = budget ? Number(budget) * 100 : null;
  const top = Math.max(...costs.months.map((m) => m.cents), b ?? 0, 1) * 1.15;
  const delta = costs.projected - costs.lastMonth;
  const empty = costs.entries.length === 0;

  return (
    <>
      <div className="ui-row ui-wrap" style={{ justifyContent: "space-between", gap: 16 }}>
        <div className="ui-col" style={{ gap: 2 }}>
          <h1 className="t-title">Costs</h1>
          <span className="t-sm c-muted">
            From the monthly amounts you enter. Final amounts are on each provider&apos;s invoice.
          </span>
        </div>
        <div className="ui-row">
          <Badge tone="plain">{costs.monthLabel}</Badge>
          <Button variant="primary" onClick={() => setAdding("")}>Add a cost</Button>
        </div>
      </div>

      <section className="ui-kpis">
        <div className="ui-kpi">
          <span className="t-label c-muted">Month to date</span>
          <span className="t-metric">{money(costs.monthToDate, true)}</span>
          <span className="t-sm c-muted">
            {costs.providerCount ? `across ${costs.providerCount} ${costs.providerCount === 1 ? "provider" : "providers"} · estimated` : "No costs entered yet"}
          </span>
        </div>
        <div className="ui-kpi">
          <span className="t-label c-muted">Projected {costs.monthName}</span>
          <span className="t-metric">{money(costs.projected)}</span>
          {costs.hasLastMonth ? (
            <span className={delta > 0 ? "t-sm c-warn" : "t-sm c-muted"}>
              {delta === 0 ? "Same as last month" : `${delta > 0 ? "+" : "−"}${money(Math.abs(delta))} vs last month`}
            </span>
          ) : (
            <span className="t-sm c-muted">No earlier months entered</span>
          )}
        </div>
        <div className="ui-kpi">
          <span className="t-label c-muted">Paying for idle things</span>
          <span className="t-metric" title="Dev Tower can't see traffic yet, so it can't tell what's idle">—</span>
          <span className="t-sm c-muted">Needs traffic data, not connected yet</span>
        </div>
        <div className="ui-kpi">
          <span className="t-label c-muted">Budget alert</span>
          <span className="t-metric">{b ? money(b) : "Off"}</span>
          <span className={b && costs.projected > b ? "t-sm c-danger" : "t-sm c-muted"}>
            {!b ? "Set one below" : costs.projected > b ? "Projected is over budget" : `${money(b - costs.projected)} of headroom left`}
          </span>
        </div>
      </section>

      {empty && (
        <Alert
          tone="vault"
          title="Add what you pay each month"
          body="Dev Tower doesn't read provider bills yet. Enter each plan or service once with the month it started; history and projections follow from that."
          action={<Button size="sm" onClick={() => setAdding("")}>Add a cost</Button>}
        />
      )}

      <div className="ui-grid2">
        <section className="dt-panel">
          <div className="dt-panel-head">
            <h2 className="dt-panel-title">Last 6 months</h2>
            <span className="t-sm c-muted">{costs.monthName} is projected</span>
          </div>
          {costs.months.length < 2 ? (
            <div className="ui-col" style={{ padding: 16, gap: 4 }}>
              <span className="t-metric">{money(costs.projected)}</span>
              <span className="t-sm c-muted">
                {empty ? "Nothing entered yet." : `Only ${costs.monthName} so far. Add older entries with the month they started to see a trend.`}
              </span>
            </div>
          ) : (
            <div
              className="dt-bars"
              role="img"
              aria-label={`Monthly spend: ${costs.months.map((m) => `${m.label} ${m.projected ? "projected " : ""}${money(m.cents)}`).join(", ")}${b ? `; budget ${money(b)}` : ""}`}
            >
              {costs.months.map((m, i) => (
                <div key={m.label} className="dt-bars-col">
                  <div className="dt-bars-track">
                    <div className={m.projected ? "dt-bars-bar is-projected" : "dt-bars-bar"} style={{ height: `${(m.cents / top) * 100}%` }} />
                    <span className="dt-bars-value t-codesm" style={{ bottom: `${(m.cents / top) * 100}%` }}>{money(m.cents)}</span>
                    {b !== null && b > 0 && (
                      <div className="dt-bars-budget" style={{ bottom: `${(b / top) * 100}%` }}>
                        {i === 0 && <span className="t-codesm c-warn">budget {money(b)}</span>}
                      </div>
                    )}
                  </div>
                  <span className="t-sm c-muted">{m.label}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="dt-panel">
          <div className="dt-panel-head">
            <h2 className="dt-panel-title">By provider</h2>
            <span className="t-sm c-muted">projected</span>
          </div>
          <div className="ui-col" style={{ padding: 16, gap: 12 }}>
            {costs.byProvider.length === 0 && <span className="t-sm c-muted">Providers appear here once you add a cost.</span>}
            {costs.byProvider.map((p) => (
              <div key={p.name} className="ui-col" style={{ gap: 4 }}>
                <div className="ui-row">
                  <span className="t-sub">{p.name}</span>
                  <span className="t-sm c-muted ui-truncate" title={p.what}>{p.what}</span>
                  <span className="t-code" style={{ marginLeft: "auto" }}>{money(p.cents)}</span>
                </div>
                <div className="dt-meter" aria-hidden>
                  <div className="dt-meter-fill" style={{ width: `${(p.cents / costs.byProvider[0]!.cents) * 100}%`, background: "var(--beacon)" }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="ui-grid2">
        <section className="dt-panel">
          <div className="dt-panel-head">
            <h2 className="dt-panel-title">By project</h2>
            <span className="t-sm c-muted">{costs.monthName}, projected</span>
          </div>
          <table className="ui-table">
            <tbody>
              {costs.byProject.map((p) => (
                <tr key={p.name}>
                  <td>
                    <div className="ui-col" style={{ gap: 0 }}>
                      {p.slug ? <Link className="t-code ui-cell-link" href={`/projects/${p.slug}`}>{p.name}</Link> : <span className="t-code">{p.name}</span>}
                      <span className="t-sm c-muted ui-truncate" title={p.what}>{p.what}</span>
                    </div>
                  </td>
                  <td className="t-code" style={{ textAlign: "right" }}>{money(p.cents, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="t-sm c-muted" style={{ margin: 0, padding: "12px 16px" }}>
            {costs.projectsWithoutCosts > 0
              ? `${costs.projectsWithoutCosts} ${costs.projectsWithoutCosts === 1 ? "project has" : "projects have"} no costs entered.`
              : "Every project has costs entered."}
          </p>
        </section>

        <section className="dt-panel">
          <div className="dt-panel-head">
            <h2 className="dt-panel-title">Budget</h2>
          </div>
          <div className="ui-col" style={{ padding: 16, gap: 8 }}>
            <div className="dt-field">
              <label htmlFor="budget">Alert me when the projected month passes</label>
              <div className="ui-row">
                <span className="t-code c-muted">$</span>
                <input
                  id="budget"
                  className="dt-input"
                  inputMode="numeric"
                  autoComplete="off"
                  style={{ maxWidth: 140 }}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value.replace(/[^0-9]/g, "").slice(0, 5))}
                  aria-describedby="budget-help"
                />
              </div>
              <span id="budget-help" className="dt-field-help">
                Shows in Alerts. Leave it empty to turn the alert off.{" "}
                <span aria-live="polite">{saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved." : saveState === "error" ? "Couldn't save." : ""}</span>
              </span>
            </div>
          </div>
        </section>
      </div>

      {tips.length > 0 && (
        <section className="dt-panel">
          <div className="dt-panel-head">
            <h2 className="dt-panel-title">Worth a look</h2>
          </div>
          <ul className="ui-col" style={{ listStyle: "none", margin: 0, padding: 16, gap: 12 }}>
            {tips.map((t) => (
              <li key={t.title} className="ui-row" style={{ gap: 12 }}>
                <div className="ui-col" style={{ gap: 2, minWidth: 0, flex: 1 }}>
                  <span className="t-sub">{t.title}</span>
                  <span className="t-sm c-muted">{t.why}</span>
                </div>
                {"href" in t.action ? (
                  <Link className="dt-btn dt-btn-sm" href={t.action.href}>{t.action.label}</Link>
                ) : (
                  <Button size="sm" onClick={() => setAdding((t.action as { provider: string }).provider)}>{t.action.label}</Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!empty && (
        <section className="dt-panel">
          <div className="dt-panel-head">
            <h2 className="dt-panel-title">What you entered</h2>
            <span className="t-sm c-muted">Removing an older cost keeps it in the months it was paid</span>
          </div>
          <div className="ui-scroll">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Provider</th>
                  <th>What</th>
                  <th>Project</th>
                  <th>Since</th>
                  <th style={{ textAlign: "right" }}>Per month</th>
                  <th><span className="ui-sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {costs.entries.map((e) => (
                  <tr key={e.id}>
                    <td className="t-sub">{e.provider}</td>
                    <td className="t-sm">{e.label}</td>
                    <td className="t-code">{e.project}</td>
                    <td className="t-codesm c-muted">{e.since}{e.ended && ` → ${e.ended}`}</td>
                    <td className="t-code" style={{ textAlign: "right" }}>{e.monthly}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {e.ended ? (
                        <Badge tone="plain">ENDED</Badge>
                      ) : removing === e.id ? (
                        <span className="ui-row" style={{ justifyContent: "flex-end" }}>
                          <Button size="sm" variant="ghost" onClick={() => setRemoving(null)}>Keep</Button>
                          <Button size="sm" variant="danger" onClick={() => remove(e.id)}>Remove</Button>
                        </span>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => setRemoving(e.id)} aria-label={`Remove ${e.provider} ${e.label}`}>Remove</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <AddCostDialog key={String(adding)} open={adding !== false} initialProvider={adding || ""} onClose={() => setAdding(false)} projects={projects} providers={providers} onAdded={() => router.refresh()} />
    </>
  );
}

function thisMonth() {
  return new Date().toISOString().slice(0, 7);
}

function AddCostDialog({
  open,
  initialProvider,
  onClose,
  projects,
  providers,
  onAdded,
}: {
  open: boolean;
  initialProvider: string;
  onClose: () => void;
  projects: { id: string; name: string }[];
  providers: string[];
  onAdded: () => void;
}) {
  const [provider, setProvider] = useState(initialProvider);
  const [label, setLabel] = useState("");
  const [monthly, setMonthly] = useState("");
  const [projectId, setProjectId] = useState("");
  const [since, setSince] = useState(thisMonth());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const validAmount = /^\d{1,5}(\.\d{1,2})?$/.test(monthly);
  const valid = provider.trim() && label.trim() && validAmount && /^\d{4}-\d{2}$/.test(since);

  function reset() {
    setProvider("");
    setLabel("");
    setMonthly("");
    setProjectId("");
    setSince(thisMonth());
    setError("");
    onClose();
  }

  async function save() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/costs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider, label, monthly, projectId: projectId || null, since }),
    });
    setBusy(false);
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't add the cost.");
    onAdded();
    reset();
  }

  return (
    <Dialog
      open={open}
      onClose={reset}
      tone="plain"
      title="Add a monthly cost"
      primary={{ label: "Add cost", disabled: !valid, loading: busy, loadingLabel: "Adding…" }}
      onConfirm={save}
    >
      <Field label="Provider" value={provider} onChange={(e) => setProvider(e.target.value)} list="cost-providers" autoComplete="off" />
      <datalist id="cost-providers">
        {providers.map((p) => <option key={p} value={p} />)}
      </datalist>
      <Field label="What it is" placeholder="Pro plan, R2 storage, acme.app domain" value={label} onChange={(e) => setLabel(e.target.value)} autoComplete="off" />
      <Field
        label="Per month (USD)"
        inputMode="decimal"
        value={monthly}
        onChange={(e) => setMonthly(e.target.value.replace(/[^0-9.]/g, ""))}
        help="Yearly bills: divide by 12."
        error={monthly && !validAmount ? "Use a number like 19 or 19.50" : undefined}
        autoComplete="off"
      />
      <div className="dt-field">
        <label htmlFor="cost-project">Project</label>
        <select id="cost-project" className="dt-input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">Workspace-wide (not one project)</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <Field label="Paid since" type="month" max={thisMonth()} value={since} onChange={(e) => setSince(e.target.value)} />
      {error && <Alert tone="danger" title="Couldn't add the cost" body={error} />}
    </Dialog>
  );
}
