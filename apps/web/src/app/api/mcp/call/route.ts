import { NextResponse } from "next/server";
import { z } from "zod";
import { callMcpTool } from "@/lib/mcp";
import { securityErrorResponse } from "@/lib/security-gate";

const Body = z.object({ tool: z.string().min(1).max(64), args: z.record(z.string(), z.unknown()).default({}) });

/** One MCP tool call from the stdio server, on behalf of a scoped MCP token. */
export async function POST(request: Request) {
  try {
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "bad_request", message: "Send { tool, args }." }, { status: 400 });
    return await callMcpTool(request, parsed.data.tool, parsed.data.args);
  } catch (err) {
    return securityErrorResponse(err);
  }
}
