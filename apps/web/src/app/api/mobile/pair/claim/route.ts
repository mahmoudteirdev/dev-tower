import { NextResponse } from "next/server";
import { z } from "zod";
import { securityErrorResponse } from "@/lib/security-gate";
import { claimPairCode } from "@/lib/security-settings";

const Body = z.object({
  code: z.string(),
  /** e.g. "iPhone 15 Pro"; shown in Settings › Security. */
  device: z.string().trim().min(1).max(60),
  /** The phone's own key (SPKI, base64), kept for signed requests later. */
  publicKey: z.string().min(40).max(2000),
});

/** The phone confirmed (Face ID or passcode): the code works once and returns its token. */
export async function POST(request: Request) {
  try {
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Send the code, a device name and the device key." }, { status: 400 });
    const { code, device, publicKey } = parsed.data;
    return NextResponse.json(await claimPairCode(code, device, publicKey));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
