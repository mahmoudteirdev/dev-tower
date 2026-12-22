import { NextResponse } from "next/server";
import { z } from "zod";
import { DELETE_GRACE_DAYS, deletePhrase } from "@/lib/account";
import prisma from "@/lib/db";
import { securityEmail } from "@/lib/devices";
import { requireEnforcedSecurity, SecurityGateError, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("rename"), name: z.string().trim().min(1).max(80) }),
  z.object({ action: z.literal("delete"), confirm: z.string(), stepUp: z.unknown().optional() }),
  z.object({ action: z.literal("cancel-delete") }),
]);

/**
 * Account changes. Deleting runs 7 days later (access.ts erases it then);
 * right away other sessions end and every device token stops working.
 */
export async function POST(request: Request) {
  try {
    const { user, session } = await requireEnforcedSecurity(request.headers);
    const body = Body.parse(await request.json());
    switch (body.action) {
      case "rename":
        await prisma.user.update({ where: { id: user.id }, data: { name: body.name } });
        return NextResponse.json({ name: body.name });
      case "delete": {
        if (body.confirm.trim().toLowerCase() !== deletePhrase(user.name)) {
          throw new SecurityGateError(`Type "${deletePhrase(user.name)}" to confirm.`, 400, "CONFIRM_MISMATCH");
        }
        await requireStepUp(request.headers, "account.delete", body.stepUp);
        const now = new Date();
        const deleteAt = new Date(now.getTime() + DELETE_GRACE_DAYS * 24 * 3600_000);
        await prisma.$transaction([
          prisma.user.update({ where: { id: user.id }, data: { deleteAt } }),
          // Phones and other browsers sign out; this one stays so you can cancel.
          prisma.session.deleteMany({ where: { userId: user.id, id: { not: session.id } } }),
          prisma.deviceToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now } }),
        ]);
        securityEmail(user.email, `Your account will be erased on ${deleteAt.toISOString().slice(0, 10)}`, "You asked to delete your Dev Tower account. To keep it, sign in before that day and cancel in Settings › Account.");
        return NextResponse.json({ deleteAt });
      }
      case "cancel-delete":
        await prisma.user.update({ where: { id: user.id }, data: { deleteAt: null } });
        return NextResponse.json({ deleteAt: null });
    }
  } catch (err) {
    return securityErrorResponse(err);
  }
}
