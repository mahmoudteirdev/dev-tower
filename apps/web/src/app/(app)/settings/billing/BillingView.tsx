"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Strip, StripList } from "@/components/ui";

type PlanId = "HOBBY" | "PRO" | "STUDIO";

interface PlanState {
  id: PlanId;
  name: string;
  status: "ACTIVE" | "TRIAL";
  trialUsed: boolean;
  renews: string | null;
  pending: boolean;
}

const ORDER: PlanId[] = ["HOBBY", "PRO", "STUDIO"];

export function BillingView({
  plan,
  plans,
  usage,
}: {
  plan: PlanState;
  plans: { id: PlanId; name: string; price: number; includes: string }[];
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

  return (
    <>
      {error && <Alert tone="danger" title={error} />}

      <section className="ui-col" style={{ gap: 12 }}>
        <div className="ui-row ui-wrap" style={{ justifyContent: "space-between" }}>
          <h2 className="t-heading">Plans</h2>
          {plan.pending && <Button size="sm" variant="primary" loading={busy === "keep"} onClick={() => act({ action: "keep" }, "keep")}>Keep {plan.name}</Button>}
        </div>
        <p style={{ margin: 0 }}>Every plan has the full security, backups and restore drills.</p>
        <StripList label="Plans" columns="100px 110px minmax(0, 1fr) auto" narrow="minmax(0, 1fr)">
          {plans.map((p) => {
            const isCurrent = p.id === plan.id;
            const up = ORDER.indexOf(p.id) > ORDER.indexOf(plan.id);
            const trial = up && plan.id === "HOBBY" && !plan.trialUsed;
            return (
              <Strip key={p.id}>
                <span className="strip-name">{p.name}</span>
                <span>{p.price ? `$${p.price} a month` : "Free"}</span>
                <span>{p.includes}</span>
                <span className="strip-end">
                  {isCurrent ? (
                    <span className="c-ok">{plan.status === "TRIAL" ? "On trial" : "Your plan"}</span>
                  ) : trial ? (
                    <Button size="sm" loading={busy === p.id} onClick={() => act({ action: "trial", plan: p.id }, p.id)} aria-label={`Start a 14-day ${p.name} trial`}>Start 14-day trial</Button>
                  ) : up || plan.status === "TRIAL" ? (
                    <Button size="sm" loading={busy === p.id} onClick={() => act({ action: "switch", plan: p.id }, p.id)}>Switch to {p.name}</Button>
                  ) : (
                    <Button size="sm" variant="ghost" aria-expanded={down === p.id} onClick={() => setDown(p.id)}>Switch to {p.name}</Button>
                  )}
                </span>
                {down === p.id && (
                  <div className="strip-full ui-col" style={{ gap: 8, paddingBlock: 8 }}>
                    <strong>If you switch to {p.name} on {plan.renews}</strong>
                    <ul style={{ margin: 0, paddingLeft: 18, listStyle: "disc" }}>
                      {down !== "STUDIO" && plan.id === "STUDIO" && <li>Client workspaces become read-only. Members keep access to what they can see now.</li>}
                      {down === "HOBBY" && <li>Your first 3 projects stay active. The others keep their last backup and stop new ones.</li>}
                      <li>Nothing is deleted. Upgrade again any time to pick up where you left off.</li>
                    </ul>
                    <span className="ui-row" style={{ gap: 8 }}>
                      <Button size="sm" loading={busy === "down"} onClick={() => act({ action: "switch", plan: down }, "down")}>Switch on {plan.renews}</Button>
                      <Button size="sm" variant="ghost" onClick={() => setDown(null)}>Keep {plan.name}</Button>
                    </span>
                  </div>
                )}
              </Strip>
            );
          })}
        </StripList>
      </section>

      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">What you use</h2>
        <dl className="ui-dl t-body" style={{ gridTemplateColumns: "150px minmax(0, 1fr)" }}>
          <dt>Projects</dt>
          <dd>{usage.projects.limit ? `${usage.projects.used} of ${usage.projects.limit}` : `${usage.projects.used}, no limit`}</dd>
          <dt>Seats</dt>
          <dd>{usage.seats.used} of {usage.seats.total}</dd>
          <dt>Client workspaces</dt>
          <dd>{usage.clientWorkspaces.allowed ? `${usage.clientWorkspaces.used}, no limit` : usage.clientWorkspaces.used ? `${usage.clientWorkspaces.used}, read-only without Studio` : "Need Studio"}</dd>
          <dt>Restore drills</dt>
          <dd>{usage.drills.total ? `${usage.drills.passed} of ${usage.drills.total} passed in the last 30 days` : "None in the last 30 days"}</dd>
        </dl>
      </section>

      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">Payment and invoices</h2>
        <p style={{ margin: 0, maxWidth: "75ch" }}>
          No payment provider is connected yet, so there&apos;s no card on file, nothing is charged and there are no invoices. Once one is connected, it will handle your card: Dev Tower never sees or stores the number.
        </p>
      </section>
    </>
  );
}
