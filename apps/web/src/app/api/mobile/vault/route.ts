import { NextResponse } from "next/server";
import { requireMobile } from "@/lib/mobile";
import { vaultList } from "@/lib/mobile-actions";
import { securityErrorResponse } from "@/lib/security-gate";

export async function GET(request: Request) {
  try {
    return NextResponse.json(await vaultList(await requireMobile(request)));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
