import { after, NextResponse } from "next/server";
import { executeBackupRun } from "@/lib/backups";
import { backupRunNow } from "@/lib/mobile-backups";
import { requireMobile } from "@/lib/mobile";
import { securityErrorResponse } from "@/lib/security-gate";

/** "Run backup now" and "Retry backup" from the phone, confirmed with Face ID. Runs continue after the response. */
export async function POST(request: Request) {
  try {
    const phone = await requireMobile(request);
    const { project, stepUp } = (await request.json().catch(() => ({}))) as { project?: unknown; stepUp?: unknown };
    const { runIds, newRunIds } = await backupRunNow(phone, project, stepUp);
    after(async () => {
      for (const id of newRunIds) await executeBackupRun(id);
    });
    return NextResponse.json({ runIds });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
