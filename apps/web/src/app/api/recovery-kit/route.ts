import { kitIdFor } from "@dev-tower/backup/kit";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const KitSchema = z.object({
  kitId: z.string().regex(/^kit_[0-9a-f]{12}$/),
  publicKey: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  stepUp: z.unknown().optional(),
});

/**
 * Stores a new Recovery Kit's public key. The words were made in the browser
 * and never reach the server. A new kit replaces the old one for new backups.
 */
export async function POST(request: Request) {
  try {
    const { kitId, publicKey, stepUp } = KitSchema.parse(await request.json());
    if (kitIdFor(Buffer.from(publicKey, "base64url")) !== kitId) {
      return NextResponse.json({ error: "Kit id doesn't match its key." }, { status: 400 });
    }
    const { user } = await requireStepUp(request.headers, "kit.create", stepUp);
    const data = { kitId, publicKey, createdAt: new Date(), confirmedAt: null };
    await prisma.recoveryKit.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
    return NextResponse.json({ kitId });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
