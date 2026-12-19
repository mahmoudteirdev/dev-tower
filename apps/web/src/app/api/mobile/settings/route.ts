import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { requireMobile, settings } from "@/lib/mobile";
import { readPrefs } from "@/lib/push";
import { securityErrorResponse } from "@/lib/security-gate";

export async function GET(request: Request) {
  try {
    const { token } = await requireMobile(request);
    return NextResponse.json(await settings(token));
  } catch (err) {
    return securityErrorResponse(err);
  }
}

const Prefs = z.object({ backups: z.boolean().optional(), projectNames: z.boolean().optional() });

/** Notification switches for this phone only. */
export async function PUT(request: Request) {
  try {
    const { token } = await requireMobile(request);
    const parsed = Prefs.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Send backups and/or projectNames as true or false." }, { status: 400 });
    const prefs = { ...readPrefs(token.pushPrefs), ...parsed.data };
    await prisma.deviceToken.update({ where: { id: token.id }, data: { pushPrefs: prefs } });
    return NextResponse.json({ prefs });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
