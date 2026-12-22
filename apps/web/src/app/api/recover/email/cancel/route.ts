import { NextResponse } from "next/server";
import { z } from "zod";
import { cancelEmailRecovery } from "@/lib/recovery";

const Body = z.object({ token: z.string().min(1).max(200) });

/** "Cancel the recovery" on the page behind the emailed link. */
export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  return NextResponse.json({ cancelled: body.success && (await cancelEmailRecovery(body.data.token)) });
}
