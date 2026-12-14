import { randomBytes } from "node:crypto";
import { sha256Hex } from "@dev-tower/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { MCP_EXPIRY_DAYS, MCP_SCOPES } from "@/lib/mcp";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const CreateTokenSchema = z
  .object({
    kind: z.enum(["MOBILE", "CLI", "MCP"]),
    label: z.string().trim().min(2).max(60),
    scopes: z.array(z.string()).default(["read:projects", "read:backups"]),
    expiresInDays: z.number().int().optional(),
  })
  .refine((b) => b.kind !== "MCP" || (b.scopes.length > 0 && b.scopes.every((s) => MCP_SCOPES.some((m) => m.id === s))), {
    message: "Pick at least one read-only scope.",
  })
  .refine((b) => b.kind !== "MCP" || MCP_EXPIRY_DAYS.includes(b.expiresInDays as 7), { message: "MCP tokens expire after 7, 30 or 90 days." });

const RenewSchema = z.object({ id: z.string().min(1), expiresInDays: z.number().int() }).refine((b) => MCP_EXPIRY_DAYS.includes(b.expiresInDays as 7), {
  message: "Renew for 7, 30 or 90 days.",
});

const days = (n: number) => new Date(Date.now() + n * 24 * 3600_000);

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
        scopes: [...new Set(body.scopes)],
        expiresAt: body.expiresInDays ? days(body.expiresInDays) : null,
      },
    });

    return NextResponse.json({
      id: record.id,
      kind: record.kind,
      label: record.label,
      token: rawToken, // Shown once only
    });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 });
    return securityErrorResponse(err);
  }
}

/** Renews an MCP token: gives access back, so it needs step-up like minting. */
export async function PATCH(request: Request) {
  try {
    const json = (await request.json()) as { stepUp?: unknown };
    const body = RenewSchema.parse(json);
    const { user } = await requireStepUp(request.headers, "token.renew", json.stepUp);
    const renewed = await prisma.deviceToken.updateMany({
      where: { id: body.id, userId: user.id, kind: "MCP", revokedAt: null },
      data: { expiresAt: days(body.expiresInDays) },
    });
    if (!renewed.count) return NextResponse.json({ error: "That token was revoked or doesn't exist." }, { status: 404 });
    return NextResponse.json({ renewed: true });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 });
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
