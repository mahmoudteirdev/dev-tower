import { randomBytes } from "node:crypto";
import { sha256Hex } from "@dev-tower/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const CreateTokenSchema = z.object({
  kind: z.enum(["MOBILE", "CLI", "MCP"]),
  label: z.string().min(2).max(60),
  scopes: z.array(z.string()).default(["read:projects", "read:backups"]),
});

export async function GET(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const tokens = await prisma.deviceToken.findMany({
      where: { userId: user.id, revokedAt: null },
      select: {
        id: true,
        kind: true,
        label: true,
        scopes: true,
        lastUsedAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ tokens });
  } catch (err) {
    return securityErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const json = (await request.json()) as { stepUp?: unknown };
    const body = CreateTokenSchema.parse(json);
    // Minting a Mobile/CLI/MCP token needs a fresh step-up proof with this request.
    const { user } = await requireStepUp(request.headers, "token.mint", json.stepUp);

    const rawToken = `dtw_${body.kind.toLowerCase()}_${randomBytes(24).toString("base64url")}`;
    const tokenHash = sha256Hex(rawToken);

    const record = await prisma.deviceToken.create({
      data: {
        userId: user.id,
        kind: body.kind,
        label: body.label,
        tokenHash,
        scopes: body.scopes,
      },
    });

    return NextResponse.json({
      id: record.id,
      kind: record.kind,
      label: record.label,
      token: rawToken, // Shown once only
    });
  } catch (err) {
    return securityErrorResponse(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing token id" }, { status: 400 });
    }

    await prisma.deviceToken.updateMany({
      where: { id, userId: user.id },
      data: { revokedAt: new Date() },
    });

    return NextResponse.json({ revoked: true });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
