import { NextResponse } from "next/server";
import { z } from "zod";
import { requireWorkspaceRole } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";
import { replaceS3Keys } from "@/lib/storage-connect";

const Body = z.object({
  accessKeyId: z.string().trim().min(3, "Enter the access key.").max(200),
  secretAccessKey: z.string().trim().min(8, "Paste the secret key.").max(400),
  stepUp: z.unknown(),
});

/** New keys for the connected bucket. */
export async function POST(request: Request) {
  try {
    const { stepUp, ...input } = Body.parse(await request.json());
    // Role first, so a proof isn't spent on something that would be refused anyway.
    const { user } = await requireEnforcedSecurity(request.headers);
    await requireWorkspaceRole(user.id, "ADMIN", { write: true });
    const who = await requireStepUp(request.headers, "storage.connect", stepUp);
    await replaceS3Keys(who, input);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 });
    return securityErrorResponse(err);
  }
}
