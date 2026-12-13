import { NextResponse } from "next/server";
import { z } from "zod";
import { canSnooze } from "@/lib/alerts";
import prisma from "@/lib/db";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

const DAY_MS = 24 * 3600_000;

/** Snooze for 1 or 7 days, or wake it now (days: 0). Security alerts can't be snoozed. */
export async function POST(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const { key, days } = z.object({ key: z.string().min(1), days: z.union([z.literal(0), z.literal(1), z.literal(7)]) }).parse(await request.json());
    const alert = await prisma.alertEvent.findUnique({ where: { userId_key: { userId: user.id, key } } });
    if (!alert || alert.resolvedAt) return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    if (!canSnooze(alert)) {
      return NextResponse.json({ error: "Leaks and shared hosts can't be snoozed." }, { status: 400 });
    }
    const snoozedUntil = days ? new Date(Date.now() + days * DAY_MS) : null;
    await prisma.alertEvent.update({ where: { id: alert.id }, data: { snoozedUntil } });
    return NextResponse.json({ snoozedUntil });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
