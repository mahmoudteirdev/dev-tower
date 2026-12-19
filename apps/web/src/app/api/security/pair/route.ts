import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireEnforcedSecurity, SecurityGateError, securityErrorResponse } from "@/lib/security-gate";
import { newPairCode } from "@/lib/security-settings";
import { requireStepUp } from "@/lib/step-up";

/** Where the phone should talk to; it's in the QR so the app needs no setup. */
function apiOrigin(request: Request) {
  return process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
}

/** A fresh 120 s pairing code for the QR. Pairing adds access, so it needs step-up. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { stepUp?: unknown };
    const { user } = await requireStepUp(request.headers, "device.pair", body.stepUp);
    const pair = await newPairCode(user.id);
    const qr = `devtower://pair?code=${pair.code}&api=${encodeURIComponent(apiOrigin(request))}`;
    return NextResponse.json({ id: pair.id, code: pair.code, expiresAt: pair.expiresAt.toISOString(), qr });
  } catch (err) {
    return securityErrorResponse(err);
  }
}

/** The web polls this while the QR is up, to show the phone landing. */
export async function GET(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const id = new URL(request.url).searchParams.get("id");
    const row = id ? await prisma.pairCode.findFirst({ where: { id, userId: user.id } }) : null;
    if (!row) throw new SecurityGateError("That code was replaced. Press New code.", 404, "NOT_FOUND");
    const status = row.claimedAt ? "paired" : row.expiresAt < new Date() ? "expired" : "pending";
    return NextResponse.json({ status, device: row.device });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
