import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { securityEmail, securityEvent } from "@/lib/devices";
import { SecurityGateError, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

/** Removes a Passkey after step-up. The last one can't go: it would lock the account out. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { id?: unknown; stepUp?: unknown };
    if (typeof body.id !== "string") throw new SecurityGateError("Say which Passkey to remove.", 400, "BAD_REQUEST");
    const { user, session } = await requireStepUp(request.headers, "passkey.remove", body.stepUp);
    const mine = await prisma.passkey.findMany({ where: { userId: user.id }, select: { id: true, name: true } });
    const target = mine.find((p) => p.id === body.id);
    if (!target) throw new SecurityGateError("That Passkey isn't on this account.", 404, "NOT_FOUND");
    if (mine.length === 1) throw new SecurityGateError("That's your last Passkey. Add another before removing it.", 409, "LAST_PASSKEY");
    await prisma.passkey.delete({ where: { id: target.id } });
    await securityEvent(user.id, session.id, "PASSKEY_REMOVED", "passkey.remove");
    securityEmail(user.email, "A Passkey was removed", `The Passkey "${target.name || "Passkey"}" was removed from your Dev Tower account and no longer works. If that wasn't you, sign in and check Settings › Security.`);
    return NextResponse.json({ removed: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
