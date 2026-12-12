import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { loadSecurityState } from "@/lib/security-gate";

/** Gate step 2: creates a new TOTP secret for a user who has a Passkey but no 2FA yet. */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const state = await loadSecurityState(session.user.id, session.session.id);
  if (!state?.gate.hasPasskey) {
    return NextResponse.json({ error: "Create a Passkey first." }, { status: 409 });
  }
  if (state.gate.has2FA) {
    // Resetting 2FA from here would let a Passkey alone replace the second factor.
    return NextResponse.json({ error: "2FA is already set up." }, { status: 409 });
  }

  const result = await auth.api.enableTwoFactor({ body: {}, headers: request.headers });
  if (result.method !== "totp") throw new Error("Expected a TOTP secret from enableTwoFactor.");
  return NextResponse.json({ totpURI: result.totpURI });
}
