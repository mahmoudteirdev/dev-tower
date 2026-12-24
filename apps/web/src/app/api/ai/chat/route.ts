import { COPILOT_TIMED_OUT, streamDevTowerCopilot } from "@dev-tower/ai";
import { createUIMessageStreamResponse, type UIMessage, type UIMessageChunk } from "ai";
import { NextResponse } from "next/server";
import { isAiProvider, knownSecretsFor, resolveAiKey, type CopilotMetadata } from "@/lib/ai-keys";
import { copilotProjects } from "@/lib/copilot-context";
import prisma from "@/lib/db";
import {
  requireEnforcedSecurity,
  securityErrorResponse,
  verifyDeviceBearerToken,
} from "@/lib/security-gate";

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization");
    let userId: string;
    if (authHeader?.startsWith("Bearer ")) {
      userId = (await verifyDeviceBearerToken(authHeader, "MOBILE")).userId;
    } else {
      userId = (await requireEnforcedSecurity(request.headers)).user.id;
    }

    const body = (await request.json()) as { messages: UIMessage[]; provider?: string };

    // Keys come only from the person's vault (or the server's .env), never from the request.
    const key = await resolveAiKey(userId, isAiProvider(body.provider) ? body.provider : undefined);
    if (!key) {
      return NextResponse.json({ error: "No model key yet. Add one in Settings → AI providers." }, { status: 400 });
    }

    const projects = await copilotProjects(userId);

    let streamed;
    try {
      streamed = await streamDevTowerCopilot(body.messages, { ...key, projects, knownSecrets: await knownSecretsFor(userId), abortSignal: request.signal });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("Redaction check failed")) {
        return NextResponse.json({ error: err.message }, { status: 422 });
      }
      throw err;
    }
    const { result, report } = streamed;
    await prisma.aiRequest.create({ data: { userId, provider: key.provider, redacted: report.count } });

    const metadata: CopilotMetadata = { provider: key.provider, redacted: report.count, keys: [...new Set(report.keys)], sent: report.sentUserText };
    // A stopped answer ends without an error. If the page is still there to read this, it was the timeout.
    const sayTimedOut = new TransformStream<UIMessageChunk, UIMessageChunk>({
      transform: (chunk, out) => out.enqueue(chunk.type === "abort" ? { type: "error", errorText: COPILOT_TIMED_OUT } : chunk),
    });
    const stream = result.toUIMessageStream({ messageMetadata: ({ part }) => (part.type === "start" ? metadata : undefined) });
    return createUIMessageStreamResponse({ stream: stream.pipeThrough(sayTimedOut) });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
