import { NextResponse } from "next/server";
import { backupView } from "@/lib/mobile-backups";
import { requireMobile } from "@/lib/mobile";
import { securityErrorResponse } from "@/lib/security-gate";

/** The project's latest backup run, for the phone's incident screen. */
export async function GET(request: Request) {
  try {
    const phone = await requireMobile(request);
    return NextResponse.json(await backupView(phone, new URL(request.url).searchParams.get("project")));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
