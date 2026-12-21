import { NextResponse } from "next/server";
import { z } from "zod";
import { startEmailRecovery } from "@/lib/recovery";

const Body = z.object({ email: z.string().max(320) });

/** Starts a 72-hour recovery. The answer never says whether the email has an account. */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    // The links must reach the inbox; with no email provider they'd only be in the server log.
    return NextResponse.json({ error: "Recovery by email isn’t available yet. Use a recovery code." }, { status: 503 });
  }
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Enter your email." }, { status: 400 });
  await startEmailRecovery(body.data.email, process.env.BETTER_AUTH_URL ?? new URL(request.url).origin);
  return NextResponse.json({ ok: true });
}
