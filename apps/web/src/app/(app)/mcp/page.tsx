import { resolve } from "node:path";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui";
import { requireAccess } from "@/lib/access";
import prisma from "@/lib/db";
import { MCP_AUDIT_DAYS, MCP_SCOPES } from "@/lib/mcp";
import { formatWhen } from "@/lib/workspace";
import { McpView, type McpAuditRow, type McpTokenRow } from "./McpView";

export const metadata = { title: "MCP hub · Dev Tower" };

const DAY = 24 * 3600_000;
const RESULT: Record<string, { label: string; tone: "ok" | "warn" | "danger" }> = {
  OK: { label: "OK", tone: "ok" },
  DENIED_SCOPE: { label: "DENIED · SCOPE", tone: "danger" },
  EXPIRED: { label: "DENIED · EXPIRED", tone: "danger" },
  NOT_FOUND: { label: "NOT FOUND", tone: "warn" },
  ERROR: { label: "ERROR", tone: "danger" },
};

/** `project=shop-api host=neon` from the stored args, or a dash. */
function argsText(json: string) {
  try {
    const entries = Object.entries(JSON.parse(json) as Record<string, unknown>);
    return entries.length ? entries.map(([k, v]) => `${k}=${String(v)}`).join(" ") : "—";
  } catch {
    return "—";
  }
}

export default async function McpPage() {
  const { user } = await requireAccess();
  const now = new Date();
  // The log keeps 90 days; older calls are dropped when the hub is opened.
  await prisma.mcpAuditLog.deleteMany({ where: { userId: user.id, createdAt: { lt: new Date(now.getTime() - MCP_AUDIT_DAYS * DAY) } } });
  const [tokens, audit] = await Promise.all([
    prisma.deviceToken.findMany({
      where: { userId: user.id, kind: "MCP", revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, label: true, scopes: true, expiresAt: true, lastUsedAt: true, _count: { select: { mcpCalls: { where: { result: "EXPIRED" } } } } },
    }),
    prisma.mcpAuditLog.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);

  const tokenRows: McpTokenRow[] = tokens.map((t) => {
    const expired = !!t.expiresAt && t.expiresAt <= now;
    const days = t.expiresAt ? Math.ceil(Math.abs(t.expiresAt.getTime() - now.getTime()) / DAY) : null;
    return {
      id: t.id,
      label: t.label,
      scopes: t.scopes.map((s) => s.replace(/:read$/, "")).join(", "),
      expired,
      expiry: !t.expiresAt ? "never expires" : expired ? `expired ${days} d ago` : `expires in ${days} d`,
      expiredOn: t.expiresAt?.toISOString().slice(0, 10) ?? null,
      refused: t._count.mcpCalls,
      lastUsed: t.lastUsedAt ? `last used ${formatWhen(t.lastUsedAt, now)}` : "not used yet",
    };
  });
  const auditRows: McpAuditRow[] = audit.map((a) => ({
    id: a.id,
    when: formatWhen(a.createdAt, now),
    client: a.client || "—",
    tool: a.toolName,
    args: argsText(a.argsJson),
    returned: a.summary || "—",
    result: RESULT[a.result] ?? { label: a.result, tone: "warn" },
  }));

  const origin = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  // The package isn't on npm yet, so in development the config runs it from this checkout.
  const server =
    process.env.NODE_ENV === "production"
      ? { command: "npx", args: ["-y", "@dev-tower/mcp"] }
      : { command: "node", args: [resolve(process.cwd(), "../../packages/mcp/src/index.ts").replaceAll("\\", "/")] };

  return (
    <>
      <PageHeader
        title="MCP server hub"
        subtitle="Let Claude, Antigravity and Cursor read your topology safely"
        actions={<Badge tone="vault">SECRETS REDACTED · VALUES NEVER RETURNED</Badge>}
      />
      <McpView scopes={[...MCP_SCOPES]} tokens={tokenRows} audit={auditRows} server={server} origin={origin} />
    </>
  );
}
