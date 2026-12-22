import { NextResponse } from "next/server";
import { z } from "zod";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { disconnect } from "@/lib/storage-connect";

const Body = z.object({ kind: z.enum(["s3", "google_drive"]) });

/** Taking access away needs no step-up, only the confirm on the page. */
export async function POST(request: Request) {
  try {
    const who = await requireEnforcedSecurity(request.headers);
    const body = Body.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Pick a storage." }, { status: 400 });
    await disconnect(who, body.data.kind);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
