import { NextResponse } from "next/server";
import { requireMobile } from "@/lib/mobile";
import { vaultCopy } from "@/lib/mobile-actions";
import { securityErrorResponse } from "@/lib/security-gate";

export async function POST(request: Request) {
  try {
    const phone = await requireMobile(request);
    const body = (await request.json().catch(() => ({}))) as { project?: unknown; env?: unknown; key?: unknown };
    const res = NextResponse.json(await vaultCopy(phone, body.project, body.env, body.key));
    res.headers.set("cache-control", "no-store");
    return res;
  } catch (err) {
    return securityErrorResponse(err);
  }
}
