import { NextResponse } from "next/server";
import { authenticateMcp, MCP_TOOLS } from "@/lib/mcp";
import { securityErrorResponse } from "@/lib/security-gate";

/** The tool list for the stdio server. Every tool is listed; calls outside the token's scopes are refused and audited. */
export async function GET(request: Request) {
  try {
    const auth = await authenticateMcp(request);
    if ("error" in auth) return auth.error;
    return NextResponse.json({
      tools: MCP_TOOLS.map((t) => ({
        name: t.name,
        description: `${t.description} Needs scope ${t.scope}${auth.token.scopes.includes(t.scope) ? "" : " (this token doesn't have it)"}.`,
        inputSchema: t.inputSchema,
      })),
    });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
