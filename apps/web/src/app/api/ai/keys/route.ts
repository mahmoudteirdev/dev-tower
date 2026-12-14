import { encryptSecret } from "@dev-tower/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AI_PROVIDERS } from "@/lib/ai-keys";
import prisma from "@/lib/db";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";

const Provider = z.enum(AI_PROVIDERS.map((p) => p.id) as ["anthropic", "google", "openai"]);
const Model = z.string().trim().max(80).regex(/^[\w.:/-]*$/, "Model ids use letters, digits and . : / - _ only.");

const Save = z.object({ provider: Provider, key: z.string().trim().min(20, "That key looks too short.").max(400), modelId: Model.optional() });
const Update = z.object({ provider: Provider, isDefault: z.literal(true).optional(), modelId: Model.nullable().optional() });

/** Saves (or replaces) one provider key, sealed with the vault key. The value is never returned. */
export async function POST(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const body = Save.parse(await request.json());
    const masterKey = process.env.VAULT_MASTER_KEY;
    if (!masterKey) throw new Error("VAULT_MASTER_KEY isn't set on the server.");
    const hasDefault = await prisma.aiProviderKey.count({ where: { userId: user.id, isDefault: true } });
    const data = { encryptedKey: encryptSecret(body.key, masterKey), keyPrefix: body.key.slice(0, 8), modelId: body.modelId || null };
    await prisma.aiProviderKey.upsert({
      where: { userId_provider: { userId: user.id, provider: body.provider } },
      create: { userId: user.id, provider: body.provider, isDefault: hasDefault === 0, ...data },
      update: data,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 });
    return securityErrorResponse(err);
  }
}

/** Makes a provider the default, or changes its model. */
export async function PATCH(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const body = Update.parse(await request.json());
    const where = { userId_provider: { userId: user.id, provider: body.provider } };
    if (!(await prisma.aiProviderKey.findUnique({ where }))) {
      return NextResponse.json({ error: "Add a key for this provider first." }, { status: 409 });
    }
    await prisma.$transaction([
      ...(body.isDefault ? [prisma.aiProviderKey.updateMany({ where: { userId: user.id }, data: { isDefault: false } })] : []),
      prisma.aiProviderKey.update({
        where,
        data: { ...(body.isDefault && { isDefault: true }), ...(body.modelId !== undefined && { modelId: body.modelId || null }) },
      }),
    ]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 });
    return securityErrorResponse(err);
  }
}

/** Removes a key. Taking access away needs no step-up. */
export async function DELETE(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const provider = Provider.parse(new URL(request.url).searchParams.get("provider"));
    const removed = await prisma.aiProviderKey.deleteMany({ where: { userId: user.id, provider } });
    if (removed.count) {
      // Keep a default if any key is left.
      const next = await prisma.aiProviderKey.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
      if (next && !(await prisma.aiProviderKey.count({ where: { userId: user.id, isDefault: true } }))) {
        await prisma.aiProviderKey.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
