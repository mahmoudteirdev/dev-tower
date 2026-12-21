import { after, NextResponse } from "next/server";
import { z } from "zod";
import { pushSecurityNotice } from "@/lib/push";
import { confirmEmailRecovery } from "@/lib/recovery";

const Body = z.object({ token: z.string().min(1).max(200) });

/** "Confirm and start 72 hours" on the page behind the emailed link. */
export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  const userId = body.success ? await confirmEmailRecovery(body.data.token) : null;
  if (!userId) return NextResponse.json({ error: "This link isn’t valid any more. Start again." }, { status: 400 });
  after(() => pushSecurityNotice(userId, "Someone started a 72-hour recovery of your account. Not you? Open Dev Tower on the web and cancel it."));
  return NextResponse.json({ ok: true });
}
