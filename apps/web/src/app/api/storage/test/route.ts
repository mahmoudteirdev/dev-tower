import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceRole } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { testConnection } from "@/lib/storage";

const Body = z.object({ kind: z.enum(["s3", "google_drive"]) });

/** "Test upload": 1 KiB there and back. */
export async function POST(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const body = Body.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Pick a storage." }, { status: 400 });
    const ws = await requireWorkspaceRole(user.id, "ADMIN");
    const error = await testConnection(ws.id, body.data.kind);
    return NextResponse.json({ ok: !error, error });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
