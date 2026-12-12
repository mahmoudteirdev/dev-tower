import { decryptSecret } from "@dev-tower/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

const RevealSchema = z.object({
  secretId: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    // High-risk step-up check: requires MFA verification within the last 10 minutes
    const { user } = await requireEnforcedSecurity(request.headers, {
      maxStepUpAgeMinutes: 10,
    });

    const masterKey = process.env.VAULT_MASTER_KEY;
    if (!masterKey) {
      return NextResponse.json({ error: "VAULT_MASTER_KEY missing" }, { status: 500 });
    }

    const { secretId } = RevealSchema.parse(await request.json());
    const secret = await prisma.encryptedSecret.findFirst({
      where: {
        id: secretId,
        environment: { project: { userId: user.id } },
      },
    });

    if (!secret) {
      return NextResponse.json({ error: "Secret not found" }, { status: 404 });
    }

    const plaintext = decryptSecret(secret.encryptedVal, masterKey);
    return NextResponse.json({
      id: secret.id,
      key: secret.key,
      value: plaintext,
      autoHideSeconds: 30,
    });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
