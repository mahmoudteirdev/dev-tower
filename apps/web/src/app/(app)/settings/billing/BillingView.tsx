"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Badge, Button, Meter, Panel } from "@/components/ui";

type PlanId = "HOBBY" | "PRO" | "STUDIO";

interface PlanState {
  id: PlanId;
  name: string;
  status: "ACTIVE" | "TRIAL";
  trialDaysLeft: number | null;
  trialEnds: string | null;
  trialUsed: boolean;
  renews: string | null;
  pending: string | null;
  extraSeats: number;
}

const ORDER: PlanId[] = ["HOBBY", "PRO", "STUDIO"];

export function BillingView({
  plan,
  plans,
  usage,
}: {
  plan: PlanState;
  plans: { id: PlanId; name: string; price: number; lines: string[] }[];
  usage: {
    seats: { used: number; total: number };
    clientWorkspaces: { used: number; allowed: boolean };
    projects: { used: number; limit: number | null };
    drills: { passed: number; total: number };
  };
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<string | null>(null);
  const [down, setDown] = useState<PlanId | null>(null);
  const current = plans.find((p) => p.id === plan.id)!;

  async function act(body: object, key: string) {
    setError(undefined);
    setBusy(key);
    const res = await fetch("/api/billing", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setBusy(null);
    if (!res.ok) {
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't work. Try again.");
      return;
    }
    setDown(null);
    router.refresh();
  }

  const badge =
    plan.status === "TRIAL" ? <Badge tone="vault">TRIAL · {plan.trialDaysLeft} {plan.trialDaysLeft === 1 ? "DAY" : "DAYS"} LEFT</Badge>
    : plan.pending ? <Badge tone="warn">CHANGES {plan.renews?.toUpperCase()}</Badge>
    : <Badge tone="ok">ACTIVE</Badge>;
  const renewLine =
    plan.status === "TRIAL" ? `Trial ends ${plan.trialEnds}. No payment provider is connected yet, so it can't turn into a paid plan.`
    : plan.id === "HOBBY" ? "Free, with nothing to renew."
    : plan.pending ? `Moves to ${plan.pending} on ${plan.renews}.`
    : `Renews ${plan.renews}. Nothing is charged: no payment provider is connected yet.`;
  const downgradeTo = down && plans.find((p) => p.id === down)!;

  return (
    <>
      {error && <Alert tone="danger" title={error} />}
      {plan.status === "TRIAL" && (
        <Alert
          tone="vault"
          title={`Your ${plan.name} trial ends in ${plan.trialDaysLeft} ${plan.trialDaysLeft === 1 ? "day" : "days"}`}
          body={`On ${plan.trialEnds} you move to Hobby: nothing is deleted, and projects over the limit become read-only. Cards can't be added until a payment provider is connected.`}
        />
      )}
      {plan.pending && (
        <Alert
          tone="warn"
          title={`You move to ${plan.pending} on ${plan.renews}`}
          body="Nothing is deleted. Projects over the new limit become read-only."
          action={<Button size="sm" loading={busy === "keep"} onClick={() => act({ action: "keep" }, "keep")}>Keep {plan.name}</Button>}
        />
      )}

      <Panel title="Plan" actions={badge}>
        <div className="ui-col" style={{ gap: 4, padding: 16 }}>
          <span className="t-title">{plan.name}</span>
          <span className="t-sm">
            {current.price ? `$${current.price} a month` : "$0"}
            {plan.id === "STUDIO" && ` + $8 per extra seat${plan.extraSeats ? ` (${plan.extraSeats} added)` : ""}`}
          </span>
          <span className="t-sm c-muted">{renewLine}</span>
        </div>
      </Panel>

      <Panel title="Plans">
        <div className="ui-row ui-wrap" style={{ gap: 12, padding: 16, alignItems: "stretch" }}>
          {plans.map((p) => {
            const isCurrent = p.id === plan.id;
            const up = ORDER.indexOf(p.id) > ORDER.indexOf(plan.id);
            const trial = up && plan.id === "HOBBY" && !plan.trialUsed;
            return (
              <div
                key={p.id}
                className="ui-col"
                style={{ gap: 8, flex: "1 1 200px", padding: 14, borderRadius: 8, border: `1px solid ${isCurrent ? "var(--beacon)" : "var(--line)"}`, background: isCurrent ? "var(--beacon-soft)" : undefined }}
              >
                <span className="ui-row" style={{ justifyContent: "space-between" }}>
                  <span className="t-sub">{p.name}</span>
                  <span className="t-code">${p.price}<span className="t-sm c-muted"> /mo</span></span>
                </span>
                <ul className="t-sm c-muted" style={{ margin: 0, paddingLeft: 18, flex: 1 }}>
                  {p.lines.map((l) => <li key={l}>{l}</li>)}
                </ul>
                {isCurrent ? (
                  <Button size="sm" disabled>Current plan</Button>
                ) : trial ? (
                  <Button size="sm" variant="primary" loading={busy === p.id} onClick={() => act({ action: "trial", plan: p.id }, p.id)}>Start 14-day trial</Button>
                ) : up || plan.status === "TRIAL" ? (
                  <Button size="sm" loading={busy === p.id} onClick={() => act({ action: "switch", plan: p.id }, p.id)}>Switch to {p.name}</Button>
                ) : (
                  <Button size="sm" variant="ghost" aria-expanded={down === p.id} onClick={() => setDown(p.id)}>Switch to {p.name}</Button>
                )}
              </div>
            );
          })}
        </div>
        {downgradeTo && (
          <div className="ui-col" style={{ gap: 8, margin: "0 16px 16px", padding: 14, borderRadius: 8, border: "1px solid var(--line)" }}>
            <span className="t-sub">If you switch to {downgradeTo.name} on {plan.renews}</span>
            <ul className="t-sm c-muted" style={{ margin: 0, paddingLeft: 18 }}>
              {down !== "STUDIO" && plan.id === "STUDIO" && <li>Client workspaces become read-only. Members keep access to what they can see now.</li>}
              {down === "HOBBY" && <li>Your first 3 projects stay active. The others keep their last backup and stop new ones.</li>}
              <li>Nothing is deleted. Upgrade again any time to pick up where you left off.</li>
            </ul>
            <span className="ui-row" style={{ gap: 8, justifyContent: "flex-end" }}>
              <Button size="sm" variant="ghost" onClick={() => setDown(null)}>Keep {plan.name}</Button>
              <Button size="sm" loading={busy === "down"} onClick={() => act({ action: "switch", plan: down }, "down")}>Switch on {plan.renews}</Button>
            </span>
          </div>
        )}
      </Panel>

      <Panel title="Usage">
        <div className="ui-col" style={{ gap: 14, padding: 16 }}>
          <Meter label="Seats" value={usage.seats.used} max={usage.seats.total} valueText={`${usage.seats.used} of ${usage.seats.total}`} />
          <Meter
            label="Client workspaces"
            value={usage.clientWorkspaces.used}
            max={usage.clientWorkspaces.allowed ? Math.max(usage.clientWorkspaces.used, 1) * 5 : Math.max(usage.clientWorkspaces.used, 1)}
            valueText={usage.clientWorkspaces.allowed ? `${usage.clientWorkspaces.used} · no limit` : usage.clientWorkspaces.used ? `${usage.clientWorkspaces.used} · read-only without Studio` : "Studio only"}
          />
          <Meter
            label="Projects"
            value={usage.projects.used}
            max={usage.projects.limit ?? Math.max(usage.projects.used, 1) * 3}
            valueText={usage.projects.limit ? `${usage.projects.used} of ${usage.projects.limit}` : `${usage.projects.used} · no limit`}
          />
          {/* Not a meter: all drills passing is good, and meters turn amber near full. */}
          <div className="ui-row" style={{ justifyContent: "space-between" }}>
            <span className="t-sm">Restore drills · 30 days</span>
            <span className={usage.drills.total && usage.drills.passed === usage.drills.total ? "t-codesm c-ok" : "t-codesm c-muted"}>
              {usage.drills.total ? `${usage.drills.passed} of ${usage.drills.total} passed` : "None yet"}
            </span>
          </div>
          <p className="t-sm c-muted" style={{ margin: 0 }}>Backup storage is billed by your own S3 and Drive, not by us.</p>
        </div>
      </Panel>

      <Panel title="Payment">
        <p className="t-sm c-muted" style={{ margin: 0, padding: 16 }}>
          No payment provider is connected yet, so there&apos;s no card on file and nothing is charged. Card details will be handled by the payment provider: Dev Tower never sees or stores the number.
        </p>
      </Panel>

      <Panel title="Invoices">
        <p className="t-sm c-muted" style={{ margin: 0, padding: 16 }}>No invoices yet. The first one comes once a payment provider is connected and a paid plan renews.</p>
      </Panel>
    </>
  );
}
