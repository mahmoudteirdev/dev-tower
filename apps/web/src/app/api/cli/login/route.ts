import { NextResponse } from "next/server";
import { z } from "zod";
import { CLI_LOGIN_MINUTES, CLI_POLL_SECONDS, newDeviceCode, newUserCode, requestIp } from "@/lib/cli";
import prisma from "@/lib/db";

const StartSchema = z.object({ device: z.string().trim().min(1).max(120) });

/** `dt login` step 1: no account yet, just a code pair. The web approves it with step-up. */
export async function POST(request: Request) {
  const parsed = StartSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Send the device name." }, { status: 400 });

  // Old requests are useless after they expire; keep the table small.
  await prisma.cliLogin.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 24 * 3600_000) } } });

  const device = newDeviceCode();
  const userCode = newUserCode();
  await prisma.cliLogin.create({
    data: {
      userCode,
      deviceCodeHash: device.hash,
      device: parsed.data.device,
      ip: requestIp(request.headers),
      expiresAt: new Date(Date.now() + CLI_LOGIN_MINUTES * 60_000),
    },
  });

  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  return NextResponse.json({
    deviceCode: device.code,
    userCode,
    verificationUri: `${origin}/cli/approve`,
    verificationUriComplete: `${origin}/cli/approve?code=${userCode}`,
    expiresIn: CLI_LOGIN_MINUTES * 60,
    interval: CLI_POLL_SECONDS,
  });
}
