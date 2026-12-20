import { NextResponse } from "next/server";
import { requireMobile } from "@/lib/mobile";
import { vaultLock } from "@/lib/mobile-actions";
import { securityErrorResponse } from "@/lib/security-gate";

/** The app went to the background (or the person pressed Lock). */
export async function POST(request: Request) {
  try {
    return NextResponse.json(await vaultLock(await requireMobile(request)));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
