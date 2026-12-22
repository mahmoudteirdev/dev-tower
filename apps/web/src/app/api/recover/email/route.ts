import { NextResponse } from "next/server";
import { z } from "zod";
import { emailMode, linkOrigin } from "@/lib/email";
import { startEmailRecovery } from "@/lib/recovery";

const Body = z.object({ email: z.string().max(320) });

/** Starts a 72-hour recovery. The answer never says whether the email has an account. */
export async function POST(request: Request) {
  // Before looking at the email, so this answer says nothing about accounts either.
  if (emailMode() === "off") {
    return NextResponse.json({ error: "Recovery by email isn’t available yet. Use a recovery code." }, { status: 503 });
  }
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Enter your email." }, { status: 400 });
  await startEmailRecovery(body.data.email, linkOrigin(request));
  return NextResponse.json({ ok: true });
}
