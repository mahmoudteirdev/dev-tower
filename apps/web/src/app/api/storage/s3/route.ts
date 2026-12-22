import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceRole } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";
import { cleanS3Location } from "@/lib/storage";
import { connectS3 } from "@/lib/storage-connect";

const Body = z.object({
  bucket: z.string().max(100),
  region: z.string().max(60),
  endpoint: z.string().max(300).optional(),
  accessKeyId: z.string().trim().min(3, "Enter the access key.").max(200),
  secretAccessKey: z.string().trim().min(8, "Paste the secret key.").max(400),
  stepUp: z.unknown(),
});

/** Connects the workspace's own bucket. Backups will leave this server for it, so it needs step-up. */
export async function POST(request: Request) {
  try {
    const { stepUp, ...input } = Body.parse(await request.json());
    // Role and typos first, so a proof isn't spent on something that would be refused anyway.
    const { user } = await requireEnforcedSecurity(request.headers);
    await requireWorkspaceRole(user.id, "ADMIN", { write: true });
    cleanS3Location(input);
    const who = await requireStepUp(request.headers, "storage.connect", stepUp);
    await connectS3(who, input);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 });
    return securityErrorResponse(err);
  }
}
