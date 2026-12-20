import { NextResponse } from "next/server";
import { requireMobile } from "@/lib/mobile";
import { vaultUnlock } from "@/lib/mobile-actions";
import { securityErrorResponse } from "@/lib/security-gate";

export async function POST(request: Request) {
  try {
    const phone = await requireMobile(request);
    const body = (await request.json().catch(() => ({}))) as { project?: unknown; stepUp?: unknown };
    return NextResponse.json(await vaultUnlock(phone, body.project, body.stepUp));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
