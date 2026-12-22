import { NextResponse } from "next/server";
import { requireEnforcedSecurity } from "@/lib/security-gate";
import { finishGoogle, type GoogleResult } from "@/lib/storage-connect";

/** Google sends the browser back here with a code. The page says how it went. */
export async function GET(request: Request) {
  let result: GoogleResult = "failed";
  try {
    const who = await requireEnforcedSecurity(request.headers);
    result = await finishGoogle(who, new URL(request.url).searchParams);
  } catch (err) {
    console.error("[dev-tower] Google Drive connect failed:", err instanceof Error ? err.message : "unknown");
  }
  const home = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || request.url;
  return NextResponse.redirect(new URL(`/settings/storage?google=${result}`, home), 303);
}
