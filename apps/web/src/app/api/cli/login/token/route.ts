import { sha256Hex } from "@dev-tower/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { CLI_POLL_SECONDS, CLI_SCOPES, CLI_TOKEN_DAYS, newCliToken } from "@/lib/cli";
import prisma from "@/lib/db";

const PollSchema = z.object({ deviceCode: z.string().min(20).max(100) });

/**
 * `dt login` step 2: the CLI polls with its device code. Once the web approves,
 * the next poll mints the token and hands it over exactly once.
 */
export async function POST(request: Request) {
  const parsed = PollSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  const login = await prisma.cliLogin.findUnique({ where: { deviceCodeHash: sha256Hex(parsed.data.deviceCode) } });
  if (!login) return NextResponse.json({ error: "invalid_code", message: "That sign-in request doesn't exist. Run dt login again." }, { status: 404 });
  if (login.status === "DONE") return NextResponse.json({ error: "already_used", message: "This sign-in was already used. Run dt login again." }, { status: 410 });
  if (login.status === "DENIED") {
    return NextResponse.json({ error: "denied", message: "The request was denied on the web." }, { status: 403 });
  }
  if (login.status === "PENDING") {
    if (login.expiresAt < new Date()) {
      return NextResponse.json({ error: "expired", message: "The code expired before it was approved. Run dt login again." }, { status: 410 });
    }
    await prisma.cliLogin.update({ where: { id: login.id }, data: { lastPollAt: new Date() } });
    return NextResponse.json({ status: "pending", interval: CLI_POLL_SECONDS });
  }

  // APPROVED: claim it first so two polls can't both mint a token.
  const claimed = await prisma.cliLogin.updateMany({ where: { id: login.id, status: "APPROVED" }, data: { status: "DONE" } });
  if (!claimed.count || !login.userId) {
    return NextResponse.json({ error: "already_used", message: "This sign-in was already used. Run dt login again." }, { status: 410 });
  }
  const minted = newCliToken();
  const expiresAt = new Date(Date.now() + CLI_TOKEN_DAYS * 24 * 3600_000);
  const record = await prisma.deviceToken.create({
    data: { userId: login.userId, kind: "CLI", label: login.device, tokenHash: minted.hash, scopes: CLI_SCOPES, expiresAt },
    include: { user: { select: { name: true, email: true } } },
  });
  await prisma.cliLogin.update({ where: { id: login.id }, data: { tokenId: record.id } });

  return NextResponse.json({
    status: "approved",
    token: minted.token, // Shown once; the CLI stores it.
    expiresAt: expiresAt.toISOString(),
    user: record.user,
  });
}
