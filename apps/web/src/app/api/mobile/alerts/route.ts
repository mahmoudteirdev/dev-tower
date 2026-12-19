import { NextResponse } from "next/server";
import { alerts, requireMobile } from "@/lib/mobile";
import { securityErrorResponse } from "@/lib/security-gate";

export async function GET(request: Request) {
  try {
    const { user, workspace } = await requireMobile(request);
    return NextResponse.json(await alerts(user.id, workspace.id));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
