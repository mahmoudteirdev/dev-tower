/**
 * Plans and what each allows. No payment provider is connected: the plan is
 * stored on the account and enforced, and nothing is charged.
 */

export type PlanId = "HOBBY" | "PRO" | "STUDIO";

export const PLANS: Record<PlanId, { name: string; priceCents: number; projects: number | null; seats: number; clientWorkspaces: boolean; drills: string }> = {
  HOBBY: { name: "Hobby", priceCents: 0, projects: 3, seats: 1, clientWorkspaces: false, drills: "none" },
  PRO: { name: "Pro", priceCents: 1200, projects: null, seats: 1, clientWorkspaces: false, drills: "monthly" },
  STUDIO: { name: "Studio", priceCents: 2900, projects: null, seats: 3, clientWorkspaces: true, drills: "weekly" },
};

export const PLAN_ORDER: PlanId[] = ["HOBBY", "PRO", "STUDIO"];
export const SEAT_CENTS = 800;
export const TRIAL_DAYS = 14;

export interface BillingFields {
  plan: string;
  trialEndsAt: Date | null;
  renewsAt: Date | null;
  pendingPlan: string | null;
  extraSeats: number;
}

export const BILLING_SELECT = { plan: true, trialEndsAt: true, renewsAt: true, pendingPlan: true, extraSeats: true } as const;

export function addMonth(d: Date) {
  const x = new Date(d);
  x.setUTCMonth(x.getUTCMonth() + 1);
  return x;
}

/**
 * The plan in force now. There is no scheduler, so trials ending and
 * downgrades landing on the renewal date are worked out on read.
 * A trial is a paid plan with trialEndsAt ahead and no renewal yet; with no
 * card to charge, an ended trial falls back to Hobby.
 */
export function billingState(u: BillingFields, now = new Date()) {
  let plan = u.plan as PlanId;
  let renewsAt = u.renewsAt;
  let pendingPlan = u.pendingPlan as PlanId | null;
  let status: "ACTIVE" | "TRIAL" = "ACTIVE";

  if (plan !== "HOBBY" && !renewsAt) {
    if (u.trialEndsAt && u.trialEndsAt > now) status = "TRIAL";
    else plan = "HOBBY";
  }
  while (renewsAt && renewsAt <= now) {
    if (pendingPlan) {
      plan = pendingPlan;
      pendingPlan = null;
    }
    renewsAt = plan === "HOBBY" ? null : addMonth(renewsAt);
  }

  const p = PLANS[plan];
  return {
    plan,
    name: p.name,
    status,
    trialEndsAt: status === "TRIAL" ? u.trialEndsAt : null,
    trialUsed: !!u.trialEndsAt,
    renewsAt,
    pendingPlan,
    extraSeats: plan === "STUDIO" ? u.extraSeats : 0,
    seats: p.seats + (plan === "STUDIO" ? u.extraSeats : 0),
    limits: p,
  };
}

export type BillingState = ReturnType<typeof billingState>;
