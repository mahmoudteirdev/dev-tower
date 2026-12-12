import { NextResponse } from "next/server";
import { securityErrorResponse } from "@/lib/security-gate";
import { createPasskeyChallenge } from "@/lib/step-up";

/** Starts a Passkey step-up; the signed response goes with the action request. */
export async function POST(request: Request) {
  try {
    return NextResponse.json(await createPasskeyChallenge(request.headers));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
