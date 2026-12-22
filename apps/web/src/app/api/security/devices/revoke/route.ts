import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { browserLabel, securityEmail, securityEvent } from "@/lib/devices";
import { requireEnforcedSecurity, SecurityGateError, securityErrorResponse } from "@/lib/security-gate";

/**
 * Takes access away with one confirm (no step-up): a paired phone, a CLI, or
 * another browser session. It stops now and the account gets an email.
 */
export async function POST(request: Request) {
  try {
    const { user, session } = await requireEnforcedSecurity(request.headers);
    const body = (await request.json().catch(() => ({}))) as { kind?: unknown; id?: unknown };
    if (typeof body.id !== "string" || (body.kind !== "session" && body.kind !== "token")) {
      throw new SecurityGateError("Say which device to revoke.", 400, "BAD_REQUEST");
    }
    let name: string;
    if (body.kind === "session") {
      if (body.id === session.id) throw new SecurityGateError("That's this browser. Use Sign out instead.", 400, "THIS_SESSION");
      const target = await prisma.session.findFirst({ where: { id: body.id, userId: user.id }, select: { userAgent: true } });
      if (!target) throw new SecurityGateError("That session already ended.", 404, "NOT_FOUND");
      await prisma.session.delete({ where: { id: body.id } });
      name = browserLabel(target.userAgent);
    } else {
      const target = await prisma.deviceToken.findFirst({
        where: { id: body.id, userId: user.id, kind: { in: ["MOBILE", "CLI"] }, revokedAt: null },
        select: { label: true, kind: true },
      });
      if (!target) throw new SecurityGateError("That device was already revoked.", 404, "NOT_FOUND");
      await prisma.deviceToken.update({ where: { id: body.id }, data: { revokedAt: new Date() } });
      name = target.kind === "CLI" ? `dt CLI · ${target.label}` : target.label;
    }
    await securityEvent(user.id, session.id, "DEVICE_REVOKED", `device.revoke.${body.kind}`);
    securityEmail(user.email, "A device was signed out", `${name} was signed out of your Dev Tower account. If that wasn't you, sign in and check Settings › Security.`);
    return NextResponse.json({ revoked: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
