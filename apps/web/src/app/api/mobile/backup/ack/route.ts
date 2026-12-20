import { NextResponse } from "next/server";
import { backupAck } from "@/lib/mobile-backups";
import { requireMobile } from "@/lib/mobile";
import { securityErrorResponse } from "@/lib/security-gate";

export async function POST(request: Request) {
  try {
    const phone = await requireMobile(request);
    const { project } = (await request.json().catch(() => ({}))) as { project?: unknown };
    return NextResponse.json(await backupAck(phone, project));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
