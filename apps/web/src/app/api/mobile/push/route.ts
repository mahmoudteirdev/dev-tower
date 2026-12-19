import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { requireMobile } from "@/lib/mobile";
import { securityErrorResponse } from "@/lib/security-gate";

const Body = z.object({ pushToken: z.string().trim().min(1).max(300).nullable() });

/** The phone registers (or clears, with null) its Expo push token. */
export async function POST(request: Request) {
  try {
    const { token } = await requireMobile(request);
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Send pushToken, or null to stop pushes." }, { status: 400 });
    await prisma.deviceToken.update({ where: { id: token.id }, data: { pushToken: parsed.data.pushToken } });
    return NextResponse.json({ registered: parsed.data.pushToken !== null });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
