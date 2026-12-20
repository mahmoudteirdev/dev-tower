import type { Metadata } from "next";
import { DocHead, DocStep } from "@/components/site/DocStep";

export const metadata: Metadata = { title: "Connect an AI agent (MCP) · Docs · Dev Tower" };

/** Mirrors MCP_TOOLS in lib/mcp.ts and MCP_SCOPES. */
const TOOLS = [
  ["topology_get", "topology:read", "Your projects with their hosting and the databases, caches and services each one uses."],
  ["db_links", "db.links:read", "Which projects use which database or cache, optionally filtered by host."],
  ["env_diff", "env.keys:read", "Env key names per environment for one project, and which are missing where."],
  ["backup_status", "backups:read", "Backup runs, their hashes and status."],
] as const;

const CONFIG = `{
  "mcpServers": {
    "dev-tower": {
      "command": "node",
      "args": ["<path to dev-tower>/packages/mcp/src/index.ts"],
      "env": {
        "DT_MCP_TOKEN": "\${DT_MCP_TOKEN}",
        "DT_API_URL": "https://devtower.app"
      }
    }
  }
}`;

export default function McpDocsPage() {
  return (
    <>
      <DocHead
        eyebrow="Guides"
        title="Connect an AI agent (MCP)"
        lead="Give Claude, Cursor or any MCP client read-only answers about your stack. Agents get names and statuses, never a secret value, and every call is logged."
      />

      <DocStep n={1} title="Create a token">
        <p className="t-body c-muted">
          In Dev Tower, open MCP and create a token. Pick only the scopes the agent needs and an expiry of 7, 30 or 90 days. Creating a token asks for your Passkey or 2FA, and the token is shown once.
        </p>
      </DocStep>

      <DocStep n={2} title="Add the server to your client">
        <p className="t-body c-muted">
          The MCP page shows this config with your own address filled in. Store the token as <code className="dt-code">DT_MCP_TOKEN</code> rather than pasting it into the file.
        </p>
        <pre className="dt-term">{CONFIG}</pre>
      </DocStep>

      <DocStep n={3} title="Read the audit log">
        <p className="t-body c-muted">Every call, including refused ones, is listed on the MCP page with the client’s name, the tool and when it ran. Revoking a token stops it at once.</p>
      </DocStep>

      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">Tools</h2>
        <div className="dt-panel">
          {TOOLS.map(([name, scope, what], i) => (
            <div key={name} className="ui-col" style={{ gap: 4, padding: "12px 16px", borderTop: i ? "1px solid var(--line)" : undefined }}>
              <div className="ui-row ui-wrap" style={{ gap: 8 }}>
                <code style={{ fontFamily: "var(--font-mono)", fontSize: 13 }}>{name}</code>
                <span className="dt-badge">{scope}</span>
              </div>
              <span className="t-sm c-muted">{what}</span>
            </div>
          ))}
        </div>
        <p className="t-sm c-muted">A tool outside the token’s scopes is refused, and the refusal is logged too.</p>
      </section>
    </>
  );
}
