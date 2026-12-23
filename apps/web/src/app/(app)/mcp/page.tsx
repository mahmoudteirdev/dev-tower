import { resolve } from "node:path";
import { PageHeader } from "@/components/PageHeader";
import { plural } from "@/components/project-issues";
import { requireAccess } from "@/lib/access";
import prisma from "@/lib/db";
import { LIST_CAP } from "@/lib/format";
import { MCP_AUDIT_DAYS, MCP_SCOPES } from "@/lib/mcp";
import { formatWhen } from "@/lib/workspace";
import { McpView, type McpAuditRow, type McpTokenRow } from "./McpView";

export const metadata = { title: "MCP hub · Dev Tower" };

const DAY = 24 * 3600_000;
const RESULT: Record<string, { label: string; tone: "ok" | "warn" | "danger" }> = {
  OK: { label: "Allowed", tone: "ok" },
  DENIED_SCOPE: { label: "Denied, no scope", tone: "danger" },
  EXPIRED: { label: "Denied, expired", tone: "danger" },
  NOT_FOUND: { label: "Not found", tone: "warn" },
  ERROR: { label: "Error", tone: "danger" },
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
    prisma.mcpAuditLog.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: LIST_CAP }),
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

  const expired = tokenRows.filter((t) => t.expired).length;
  const live = tokenRows.length - expired;

  const origin = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  // The package isn't on npm yet, so in development the config runs it from this checkout.
  const server =
    process.env.NODE_ENV === "production"
      ? { command: "npx", args: ["-y", "@dev-tower/mcp"] }
      : { command: "node", args: [resolve(process.cwd(), "../../packages/mcp/src/index.ts").replaceAll("\\", "/")] };

  return (
    <>
      <PageHeader
        title={
          expired ? `${plural(expired, "agent token")} ${expired === 1 ? "has" : "have"} expired`
          : live ? `${plural(live, "agent token")} can read your projects`
          : "No agent can read your projects yet"
        }
        subtitle="MCP lets Claude, Antigravity and Cursor see how your projects fit together. It never returns secret values."
      />
      <McpView scopes={[...MCP_SCOPES]} tokens={tokenRows} audit={auditRows} server={server} origin={origin} />
    </>
  );
}
