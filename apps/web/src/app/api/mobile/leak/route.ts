import { NextResponse } from "next/server";
import { z } from "zod";
import { requireMobile } from "@/lib/mobile";
import { leakStep, leakView } from "@/lib/mobile-actions";
import { securityErrorResponse } from "@/lib/security-gate";

export async function GET(request: Request) {
  try {
    const phone = await requireMobile(request);
    return NextResponse.json(await leakView(phone, new URL(request.url).searchParams.get("project")));
  } catch (err) {
    return securityErrorResponse(err);
  }
}

const Body = z.object({ project: z.string(), action: z.string(), key: z.string(), value: z.string().optional(), stepUp: z.unknown().optional() });

export async function POST(request: Request) {
  try {
    const phone = await requireMobile(request);
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Send the project, the step and the key." }, { status: 400 });
    const { project, ...step } = parsed.data;
    return NextResponse.json(await leakStep(phone, project, step));
  } catch (err) {
    return securityErrorResponse(err);
  }
}
