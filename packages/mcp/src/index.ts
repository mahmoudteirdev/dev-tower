#!/usr/bin/env node
/**
 * Dev Tower MCP server over stdio. It holds no logic of its own: it lists the
 * tools the Dev Tower API offers and forwards each call with the token from
 * DT_MCP_TOKEN. Scope checks, redaction and the audit log all happen on the
 * server, so a stale or tampered copy of this file can't widen access.
 *
 * Env: DT_MCP_TOKEN (required), DT_API_URL (default https://dev-tower.vercel.app).
 */
// `Server` rather than `McpServer`: the tool list and its JSON Schemas come from the API at runtime.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const raw = process.env.DT_MCP_TOKEN?.trim() ?? "";
// A client that doesn't expand `${DT_MCP_TOKEN}` passes the placeholder through; treat it as unset.
const token = raw.startsWith("${") ? "" : raw;
const api = (process.env.DT_API_URL?.trim() || "https://dev-tower.vercel.app").replace(/\/+$/, "");

const server = new Server({ name: "dev-tower", version: "0.1.0" }, { capabilities: { tools: {} } });

type ApiError = { error?: string; message?: string };

/** One request to the Dev Tower API as this token. Errors come back as the API's own sentence. */
async function request<T>(path: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  if (!token) return { ok: false, message: "DT_MCP_TOKEN isn't set. Create a token in Dev Tower → MCP and store it in your environment." };
  const signal = AbortSignal.timeout(15_000);
  try {
    const res = await fetch(`${api}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        // Shown in the hub's audit log so you can tell Claude from Cursor.
        "x-dt-client": server.getClientVersion()?.name ?? "MCP client",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    const json = (await res.json().catch((err) => {
      if (signal.aborted) throw err;
      return {};
    })) as T & ApiError;
    if (!res.ok) return { ok: false, message: json.message ?? json.error ?? `Dev Tower answered ${res.status}.` };
    return { ok: true, data: json };
  } catch (err) {
    if (signal.aborted) return { ok: false, message: `Dev Tower at ${api} timed out: no answer in 15 seconds.` };
    return { ok: false, message: `Couldn't reach Dev Tower at ${api}: ${err instanceof Error ? err.message : String(err)}` };
  }
}

server.setRequestHandler(ListToolsRequestSchema, async () => {
  const res = await request<{ tools: { name: string; description: string; inputSchema: { type: "object"; properties?: Record<string, object> } }[] }>(
    "/api/mcp/tools",
  );
  if (!res.ok) throw new Error(res.message);
  return { tools: res.data.tools };
});

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const res = await request<{ data: unknown; summary: string }>("/api/mcp/call", { tool: req.params.name, args: req.params.arguments ?? {} });
  if (!res.ok) return { isError: true, content: [{ type: "text", text: res.message }] };
  return { content: [{ type: "text", text: JSON.stringify(res.data.data, null, 2) }] };
});

await server.connect(new StdioServerTransport());
// stdout carries the protocol; anything for people goes to stderr.
console.error(`[dev-tower-mcp] connected to ${api}${token ? "" : " (DT_MCP_TOKEN isn't set)"}`);
