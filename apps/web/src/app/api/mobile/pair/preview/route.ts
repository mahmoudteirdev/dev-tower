import { NextResponse } from "next/server";
import { securityErrorResponse } from "@/lib/security-gate";
import { previewPairCode } from "@/lib/security-settings";

/** The phone scanned a code: whose account is it, before the user confirms with Face ID. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { code?: unknown };
    return NextResponse.json(await previewPairCode(body.code));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
