import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { addMonth, BILLING_SELECT, billingState, PLAN_ORDER, TRIAL_DAYS } from "@/lib/plans";
import { requireEnforcedSecurity, SecurityGateError, securityErrorResponse } from "@/lib/security-gate";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("trial"), plan: z.enum(["PRO", "STUDIO"]) }),
  z.object({ action: z.literal("switch"), plan: z.enum(["HOBBY", "PRO", "STUDIO"]) }),
  /** "Keep Studio": drops a downgrade waiting for renewal. */
  z.object({ action: z.literal("keep") }),
  z.object({ action: z.literal("seat") }),
]);

function refuse(message: string): never {
  throw new SecurityGateError(message, 409, "BILLING_REFUSED");
}

/**
 * Changes the signed-in person's own plan. No payment provider is connected,
 * so nothing is charged: upgrades apply now, downgrades at the renewal date,
 * and a trial that ends without a card falls back to Hobby.
 */
export async function POST(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const body = Body.parse(await request.json());
    const b = billingState(await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: BILLING_SELECT }));
    const now = new Date();
    // Save what's in force now (a trial that ended, a downgrade that landed) along with the change.
    const settled = { plan: b.plan, renewsAt: b.renewsAt, pendingPlan: b.pendingPlan };
    let data: Partial<typeof settled> & { trialEndsAt?: Date; extraSeats?: number };

    switch (body.action) {
      case "trial":
        if (b.plan !== "HOBBY" || b.trialUsed) refuse("A trial is available once, from Hobby.");
        data = { plan: body.plan, trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * 24 * 3600_000), renewsAt: null, pendingPlan: null };
        break;
      case "switch": {
        if (body.plan === b.plan) refuse(`You're on ${b.name} already.`);
        const up = PLAN_ORDER.indexOf(body.plan) > PLAN_ORDER.indexOf(b.plan);
        if (b.status === "TRIAL") data = { plan: body.plan }; // nothing paid yet: any switch is immediate
        else if (up) data = { plan: body.plan, renewsAt: b.renewsAt ?? addMonth(now), pendingPlan: null };
        else data = { ...settled, pendingPlan: body.plan };
        break;
      }
      case "keep":
        data = { ...settled, pendingPlan: null };
        break;
      case "seat":
        if (b.plan !== "STUDIO") refuse("Extra seats come with Studio.");
        data = { ...settled, extraSeats: b.extraSeats + 1 };
        break;
    }
    await prisma.user.update({ where: { id: user.id }, data: { ...settled, ...data } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
