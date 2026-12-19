import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeUserCode } from "@/lib/cli";
import prisma from "@/lib/db";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const DecisionSchema = z.object({ code: z.string().min(8).max(12), decision: z.enum(["approve", "deny"]) });

/** /cli/approve: approving gives a terminal access, so it needs step-up. Denying needs only the session. */
export async function POST(request: Request) {
  try {
    const json = (await request.json()) as { stepUp?: unknown };
    const body = DecisionSchema.parse(json);
    const code = normalizeUserCode(body.code);
    if (!code) return NextResponse.json({ error: "That code doesn't look right. It has 8 letters, like WDJB-MJHT." }, { status: 400 });

    const { user } =
      body.decision === "approve" ? await requireStepUp(request.headers, "cli.approve", json.stepUp) : await requireEnforcedSecurity(request.headers);

    const done = await prisma.cliLogin.updateMany({
      where: { userCode: code, status: "PENDING", expiresAt: { gt: new Date() } },
      data: { status: body.decision === "approve" ? "APPROVED" : "DENIED", userId: user.id },
    });
    if (!done.count) return NextResponse.json({ error: "This code expired or was already used. Run dt login again." }, { status: 410 });
    return NextResponse.json({ status: body.decision === "approve" ? "approved" : "denied" });
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: err.issues[0]?.message }, { status: 400 });
    return securityErrorResponse(err);
  }
}
