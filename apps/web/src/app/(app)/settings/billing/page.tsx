import { PageHeader } from "@/components/PageHeader";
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

  return (
    <>
      <PageHeader title="Settings" subtitle="Your plan, what you use, and every invoice. Security features are on every plan." />
      <SettingsTabs active="billing" />
      <BillingView
        plan={{
          id: b.plan,
          name: b.name,
          status: b.status,
          trialDaysLeft: b.trialEndsAt ? Math.max(1, Math.ceil((b.trialEndsAt.getTime() - now.getTime()) / DAY_MS)) : null,
          trialEnds: b.trialEndsAt ? day(b.trialEndsAt) : null,
          trialUsed: b.trialUsed,
          renews: b.renewsAt ? day(b.renewsAt) : null,
          pending: b.pendingPlan ? PLANS[b.pendingPlan].name : null,
          extraSeats: b.extraSeats,
        }}
        plans={PLAN_ORDER.map((id) => ({
          id,
          name: PLANS[id].name,
          price: PLANS[id].priceCents / 100,
          lines: [
            PLANS[id].projects ? `${PLANS[id].projects} projects` : "Unlimited projects",
            PLANS[id].clientWorkspaces ? "A workspace per client" : "Personal workspace only",
            `${PLANS[id].seats} ${PLANS[id].seats === 1 ? "seat" : "seats"}${id === "STUDIO" ? ` · $${SEAT_CENTS / 100} per extra seat` : ""}`,
            PLANS[id].drills === "none" ? "Restore drills when you run them" : `${PLANS[id].drills[0]!.toUpperCase()}${PLANS[id].drills.slice(1)} restore drills`,
          ],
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
