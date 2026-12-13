import { decryptSecret } from "@dev-tower/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { requireProject } from "@/lib/members";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const RevealSchema = z.object({
  projectId: z.string().min(1),
  key: z.string().min(1),
  stepUp: z.unknown().optional(),
});

const ENVS = ["local", "preview", "production"];

/** Reveals one env key in every environment of one project: one proof, one key. */
export async function POST(request: Request) {
  try {
    const { projectId, key, stepUp } = RevealSchema.parse(await request.json());

    const masterKey = process.env.VAULT_MASTER_KEY;
    if (!masterKey) {
      return NextResponse.json({ error: "VAULT_MASTER_KEY missing" }, { status: 500 });
    }

    // Look the key up first, so a typo doesn't use up the proof.
    const { user } = await requireEnforcedSecurity(request.headers);
    // Client viewers never see key names or values.
    await requireProject(user.id, { id: projectId }, "DEVELOPER");
    const secrets = await prisma.encryptedSecret.findMany({
      where: { key, environment: { projectId, name: { in: ENVS } } },
      include: { environment: { select: { name: true } } },
    });
    if (secrets.length === 0) {
      return NextResponse.json({ error: "Secret not found" }, { status: 404 });
    }

    // Step-up: a fresh Passkey or 6-digit code with this request.
    const { method } = await requireStepUp(request.headers, "vault.reveal", stepUp);

    const values: Record<string, string | null> = {};
    for (const s of secrets) {
      try {
        values[s.environment.name] = decryptSecret(s.encryptedVal, masterKey);
      } catch {
        values[s.environment.name] = null;
      }
    }

    await prisma.projectEvent.create({
      data: {
        projectId,
        actor: user.name,
        via: `web · ${method === "passkey" ? "Passkey" : "code"}`,
        kind: "SECURITY",
        what: `Revealed ${key} (30 s)`,
      },
    });

    return NextResponse.json({ key, values, autoHideSeconds: 30 });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
