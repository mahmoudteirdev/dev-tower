import { NextResponse } from "next/server";
import { deviceChallenge } from "@/lib/device-proof";
import { requireMobile } from "@/lib/mobile";
import { SecurityGateError, securityErrorResponse } from "@/lib/security-gate";

const ACTIONS = ["vault.unlock", "leak.update", "backup.run"];

/** A challenge for the phone's key to sign (after Face ID), good for 2 minutes and one action. */
export async function POST(request: Request) {
  try {
    const { token } = await requireMobile(request);
    const { action } = (await request.json().catch(() => ({}))) as { action?: string };
    if (!action || !ACTIONS.includes(action)) throw new SecurityGateError("Unknown action.", 400, "BAD_REQUEST");
    return NextResponse.json({ challenge: deviceChallenge(token.id, action) });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
