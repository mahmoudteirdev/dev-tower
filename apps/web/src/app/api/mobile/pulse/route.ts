import { NextResponse } from "next/server";
import { pulse, requireMobile } from "@/lib/mobile";
import { securityErrorResponse } from "@/lib/security-gate";

export async function GET(request: Request) {
  try {
    const { workspace } = await requireMobile(request);
    return NextResponse.json(await pulse(workspace.id, workspace.role));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
