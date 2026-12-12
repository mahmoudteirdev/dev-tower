import { decryptSecret } from "@dev-tower/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const RevealSchema = z.object({
  secretId: z.string().min(1),
  stepUp: z.unknown().optional(),
});

export async function POST(request: Request) {
  try {
    const { secretId, stepUp } = RevealSchema.parse(await request.json());
    // Step-up: a fresh Passkey or 6-digit code with this request; one proof, one reveal.
    const { user } = await requireStepUp(request.headers, "vault.reveal", stepUp);

    const masterKey = process.env.VAULT_MASTER_KEY;
    if (!masterKey) {
      return NextResponse.json({ error: "VAULT_MASTER_KEY missing" }, { status: 500 });
    }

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
