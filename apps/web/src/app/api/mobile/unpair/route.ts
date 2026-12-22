import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { securityEmail, securityEvent } from "@/lib/devices";
import { requireMobile } from "@/lib/mobile";
import { securityErrorResponse } from "@/lib/security-gate";

/** "Unpair this phone": its token stops working now, and the account gets an email. */
export async function POST(request: Request) {
  try {
    const { token, user } = await requireMobile(request);
    await prisma.deviceToken.update({ where: { id: token.id }, data: { revokedAt: new Date(), pushToken: null } });
    await securityEvent(user.id, null, "DEVICE_REVOKED", "device.unpair");
    securityEmail(user.email, "A phone was unpaired", `${token.label} was unpaired from your Dev Tower account. If that wasn't you, sign in and check Settings › Security.`);
    return NextResponse.json({ unpaired: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
