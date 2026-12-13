import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

/** The user typed words 4 and 17 back on their device; mark the kit confirmed. */
export async function POST(request: Request) {
  try {
    const { kitId } = z.object({ kitId: z.string().min(1) }).parse(await request.json());
    const { user } = await requireEnforcedSecurity(request.headers);
    const { count } = await prisma.recoveryKit.updateMany({
      where: { userId: user.id, kitId },
      data: { confirmedAt: new Date() },
    });
    if (count === 0) return NextResponse.json({ error: "That kit isn't your current kit." }, { status: 404 });
    return NextResponse.json({ confirmed: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
