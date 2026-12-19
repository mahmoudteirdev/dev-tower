import { NextResponse } from "next/server";
import { securityErrorResponse, verifyDeviceBearerToken } from "@/lib/security-gate";

/** The paired phone checks its token: who it belongs to and what it may do. */
export async function GET(request: Request) {
  try {
    const token = await verifyDeviceBearerToken(request.headers.get("authorization"), "MOBILE");
    return NextResponse.json({
      user: { name: token.user.name, email: token.user.email },
      device: { label: token.label, scopes: token.scopes, expiresAt: token.expiresAt },
    });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
