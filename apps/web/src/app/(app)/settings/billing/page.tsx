import { PageHeader } from "@/components/PageHeader";
import { plural } from "@/components/project-issues";
import { requireAccess } from "@/lib/access";
import prisma from "@/lib/db";
import { seatsUsed } from "@/lib/members";
import { BILLING_SELECT, billingState, PLAN_ORDER, PLANS, SEAT_CENTS } from "@/lib/plans";
import { SettingsTabs } from "../SettingsTabs";
import { BillingView } from "./BillingView";

export const metadata = { title: "Billing · Dev Tower" };

const DAY_MS = 24 * 3600_000;
const day = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** The signed-in person's own plan: it covers every workspace they own. */
export default async function BillingPage() {
  const { user } = await requireAccess();
  const now = new Date();
  const b = billingState(await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: BILLING_SELECT }), now);
  const [seats, clientWorkspaces, projects, drills] = await Promise.all([
    seatsUsed(user.id),
    prisma.workspace.count({ where: { ownerId: user.id, kind: "CLIENT" } }),
    prisma.project.count({ where: { workspace: { ownerId: user.id, kind: "PERSONAL" }, archivedAt: null } }),
    prisma.restoreDrill.findMany({
      where: { target: "scratch", status: { not: "RUNNING" }, startedAt: { gte: new Date(now.getTime() - 30 * DAY_MS) }, run: { job: { project: { workspace: { ownerId: user.id } } } } },
      select: { status: true },
    }),
  ]);
  const passed = drills.filter((d) => d.status === "PASSED").length;

  const daysLeft = b.trialEndsAt ? Math.max(1, Math.ceil((b.trialEndsAt.getTime() - now.getTime()) / DAY_MS)) : 0;
  const renews = b.renewsAt ? day(b.renewsAt) : null;
  const monthly = (PLANS[b.plan].priceCents + b.extraSeats * SEAT_CENTS) / 100;
  const title = b.status === "TRIAL" ? `Your ${b.name} trial ends in ${plural(daysLeft, "day")}`
    : b.pendingPlan ? `You move to ${PLANS[b.pendingPlan].name} on ${renews}`
    : b.plan === "HOBBY" ? "You’re on Hobby, free"
    : `You’re on ${b.name}, $${monthly} a month`;
  const subtitle = b.status === "TRIAL" ? `On ${day(b.trialEndsAt!)} you move to Hobby: nothing is deleted, and projects over the limit become read-only. Cards can’t be added until a payment provider is connected.`
    : b.pendingPlan ? "Nothing is deleted. Projects over the new limit become read-only."
    : b.plan === "HOBBY" ? undefined
    : `Renews ${renews}. Nothing is charged: no payment provider is connected yet.${b.extraSeats ? ` Includes ${plural(b.extraSeats, "extra seat")}.` : ""}`;

  return (
    <>
      <SettingsTabs active="billing" />
      <PageHeader title={title} subtitle={subtitle} />
      <BillingView
        plan={{
          id: b.plan,
          name: b.name,
          status: b.status,
          trialUsed: b.trialUsed,
          renews,
          pending: !!b.pendingPlan,
        }}
        plans={PLAN_ORDER.map((id) => ({
          id,
          name: PLANS[id].name,
          price: PLANS[id].priceCents / 100,
          includes: [
            PLANS[id].projects ? `${PLANS[id].projects} projects` : "Unlimited projects",
            PLANS[id].clientWorkspaces ? "a workspace per client" : "personal workspace only",
            `${plural(PLANS[id].seats, "seat")}${id === "STUDIO" ? `, then $${SEAT_CENTS / 100} per extra seat` : ""}`,
          ].join(", "),
        }))}
        usage={{
          seats: { used: seats, total: b.seats },
          clientWorkspaces: { used: clientWorkspaces, allowed: b.limits.clientWorkspaces },
          projects: { used: projects, limit: b.limits.projects },
          drills: { passed, total: drills.length },
        }}
      />
    </>
  );
}
