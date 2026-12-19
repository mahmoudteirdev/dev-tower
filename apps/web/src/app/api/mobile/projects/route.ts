import { NextResponse } from "next/server";
import { projects, requireMobile } from "@/lib/mobile";
import { securityErrorResponse } from "@/lib/security-gate";

export async function GET(request: Request) {
  try {
    const { workspace } = await requireMobile(request);
    return NextResponse.json(await projects(workspace.id));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
