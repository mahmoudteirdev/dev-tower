import { NextResponse } from "next/server";
import { guardRulesFor } from "@/lib/cli";
import { securityErrorResponse, verifyDeviceBearerToken } from "@/lib/security-gate";

/** `dt guard`: salted fingerprints of your vault values. Values never leave the server. */
export async function GET(request: Request) {
  try {
    const token = await verifyDeviceBearerToken(request.headers.get("authorization"), "CLI");
    return NextResponse.json(await guardRulesFor(token.userId));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
