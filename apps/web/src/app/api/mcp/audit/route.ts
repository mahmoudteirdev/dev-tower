import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import {
  requireEnforcedSecurity,
  securityErrorResponse,
  verifyDeviceBearerToken,
} from "@/lib/security-gate";

const AuditSchema = z.object({
  toolName: z.string().min(1),
  argsJson: z.string().default("{}"),
  redacted: z.boolean().default(true),
});

export async function GET(request: Request) {
  try {
    const { user } = await requireEnforcedSecurity(request.headers);
    const logs = await prisma.mcpAuditLog.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return NextResponse.json({ logs });
  } catch (err) {
    return securityErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const token = await verifyDeviceBearerToken(request.headers.get("authorization"), "MCP");
    const body = AuditSchema.parse(await request.json());

    const entry = await prisma.mcpAuditLog.create({
      data: {
        userId: token.userId,
        toolName: body.toolName,
        argsJson: body.argsJson,
        redacted: body.redacted,
      },
    });
    return NextResponse.json({ entry });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
