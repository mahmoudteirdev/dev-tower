import { NextResponse } from "next/server";
import { assistantReply } from "@/lib/mobile-backups";
import { requireMobile } from "@/lib/mobile";
import { securityErrorResponse } from "@/lib/security-gate";

/** Copilot on the phone: the whole reply at once, with how many values were redacted. */
export async function POST(request: Request) {
  try {
    const phone = await requireMobile(request);
    const { messages } = (await request.json().catch(() => ({}))) as { messages?: unknown };
    return NextResponse.json(await assistantReply(phone, messages));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
