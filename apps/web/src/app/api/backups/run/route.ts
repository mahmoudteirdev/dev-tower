import { after, NextResponse } from "next/server";
import { z } from "zod";
import { createBackupRuns, executeBackupRun } from "@/lib/backups";
import { requireWorkspaceRole } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

const RunSchema = z.object({ projectId: z.string().optional(), jobId: z.string().optional() });

/** "Run backup now" (every database, or one project) and "Retry" (one job). Runs continue after the response. */
export async function POST(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const scope = RunSchema.parse(await request.json().catch(() => ({})));
    const ws = await requireWorkspaceRole(user.id, "DEVELOPER");
    const { runIds, newRunIds } = await createBackupRuns(ws, scope);
    after(async () => {
      for (const id of newRunIds) await executeBackupRun(id);
    });
    return NextResponse.json({ runIds });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
