"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { plural } from "@/components/project-issues";
import { Alert, Button, Dialog, Field, Pager, Strip, StripList, usePages } from "@/components/ui";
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
  const entries = usePages(costs.entries);

  // Budget updates the header and chart line as you type; it saves after a pause.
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
      <PageHeader
        title={empty ? "No costs entered yet" : `${costs.monthName} will cost about ${money(costs.projected)}`}
        subtitle={
          <>
            {!empty && (
              <>
                {money(costs.monthToDate, true)} so far
                {costs.hasLastMonth && (delta === 0 ? ", the same as last month" : <>, <span className={delta > 0 ? "c-warn" : undefined}>{money(Math.abs(delta))} {delta > 0 ? "more" : "less"} than last month</span></>)}
                {b ? (
                  <>, {costs.projected > b ? <span className="c-danger">{money(costs.projected - b)} over your {money(b)} budget</span> : `${money(b - costs.projected)} under your ${money(b)} budget`}</>
                ) : ""}
                .{" "}
              </>
            )}
            Worked out from the monthly amounts you enter; the final ones are on each provider&apos;s invoice.
          </>
        }
        actions={<Button variant="primary" onClick={() => setAdding("")}>Add a cost</Button>}
      />

      {empty && (
        <p className="t-body" style={{ margin: 0, maxWidth: "68ch" }}>
          Dev Tower doesn&apos;t read provider bills yet. Enter each plan or service once with the month it started; history and projections follow from that.
        </p>
      )}

      <div className="ui-grid2" style={{ gap: "32px 48px" }}>
        {!empty && (
          <>
        <section className="ui-col" style={{ gap: 12 }}>
          <div className="ui-row ui-wrap" style={{ gap: "4px 16px", alignItems: "baseline" }}>
            <h2 className="t-heading">Last 6 months</h2>
            {costs.months.length > 1 && <span className="t-sm c-muted">{costs.monthName} is projected</span>}
          </div>
          {costs.months.length < 2 ? (
            <p className="t-body c-muted" style={{ margin: 0 }}>
              Only {costs.monthName} so far. Add older entries with the month they started to see a trend.
            </p>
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

        <CostTable title="By provider" rows={costs.byProvider.map((p) => ({ ...p, slug: null }))} />

        <section className="ui-col" style={{ gap: 12 }}>
          <CostTable title="By project" rows={costs.byProject} />
          {costs.projectsWithoutCosts > 0 && (
            <span className="t-sm c-muted">{plural(costs.projectsWithoutCosts, "project has", "projects have")} no costs entered.</span>
          )}
        </section>

          </>
        )}
        <section className="ui-col" style={{ gap: 12 }}>
          <h2 className="t-heading">Budget</h2>
          <div className="dt-field">
            <label htmlFor="budget">Alert me when the projected month passes</label>
            <div className="ui-row">
              <span className="c-muted">$</span>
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
        </section>
      </div>

      {tips.length > 0 && (
        <section className="ui-col" style={{ gap: 12 }}>
          <h2 className="t-heading">Worth a look</h2>
          <StripList label="Worth a look" columns="minmax(0, 1fr) auto" narrow="minmax(0, 1fr)">
            {tips.map((t) => (
              <Strip key={t.title}>
                <div className="ui-col" style={{ gap: 2 }}>
                  <span className="strip-name">{t.title}</span>
                  <span className="t-sm c-muted">{t.why}</span>
                </div>
                <span>
                  {"href" in t.action ? (
                    <Link className="dt-btn dt-btn-sm" href={t.action.href}>{t.action.label}</Link>
                  ) : (
                    <Button size="sm" onClick={() => setAdding((t.action as { provider: string }).provider)}>{t.action.label}</Button>
                  )}
                </span>
              </Strip>
            ))}
          </StripList>
        </section>
      )}

      {!empty && (
        <section className="ui-col" style={{ gap: 12 }}>
          <h2 className="t-heading">What you entered</h2>
          <div className="ui-scroll">
            <table className="ui-table is-strips" role="table" aria-label="What you entered">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader">Provider</th>
                  <th role="columnheader">What</th>
                  <th role="columnheader">Project</th>
                  <th role="columnheader">Since</th>
                  <th role="columnheader">Per month</th>
                  <th role="columnheader"><span className="ui-sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {entries.rows.map((e) => (
                  <tr key={e.id} role="row">
                    <td role="cell" className="strip-name">{e.provider}</td>
                    <td role="cell">{e.label}</td>
                    <td role="cell">{e.project}</td>
                    <td role="cell" data-label="Since" className="c-muted">{e.since}{e.ended && ` to ${e.ended}`}</td>
                    <td role="cell" data-label="Per month" style={{ fontVariantNumeric: "tabular-nums" }}>{e.monthly}</td>
                    <td role="cell" style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {e.ended ? (
                        <span className="c-muted">Ended</span>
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
          <Pager {...entries.pager} label="Costs" />
          <span className="t-sm c-muted">Removing an older cost keeps it in the months it was paid.</span>
        </section>
      )}

      <AddCostDialog key={String(adding)} open={adding !== false} initialProvider={adding || ""} onClose={() => setAdding(false)} projects={projects} providers={providers} onAdded={() => router.refresh()} />
    </>
  );
}

/** What this month comes to, split one way. */
function CostTable({ title, rows }: { title: string; rows: { name: string; slug: string | null; what: string; cents: number }[] }) {
  return (
    <section className="ui-col" style={{ gap: 12 }}>
      <h2 className="t-heading">{title}</h2>
      <table className="ui-table" aria-label={title}>
        <tbody>
          {rows.map((p) => (
            <tr key={p.name}>
              <td style={{ paddingLeft: 0 }}>
                <span className="t-sub">{p.slug ? <Link href={`/projects/${p.slug}`}>{p.name}</Link> : p.name}</span>
                <div className="c-muted">{p.what}</div>
              </td>
              <td className="t-body" style={{ textAlign: "right", paddingRight: 0, fontVariantNumeric: "tabular-nums" }}>{money(p.cents, true)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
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
