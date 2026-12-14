"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { StepUpDialog, stepUpRequest, type StepUpFailure, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Badge, Button, Field, Panel, Terminal } from "@/components/ui";

export type McpTokenRow = {
  id: string;
  label: string;
  scopes: string;
  expired: boolean;
  expiry: string;
  expiredOn: string | null;
  refused: number;
  lastUsed: string;
};
export type McpAuditRow = {
  id: string;
  when: string;
  client: string;
  tool: string;
  args: string;
  returned: string;
  result: { label: string; tone: "ok" | "warn" | "danger" };
};

const EXPIRY = [7, 30, 90] as const;
const CLIENTS = [
  { id: "Claude", file: "claude_desktop_config.json" },
  { id: "Antigravity", file: "antigravity/mcp.json" },
  { id: "Cursor", file: ".cursor/mcp.json" },
] as const;

export function McpView({
  scopes,
  tokens,
  audit,
  server,
  origin,
}: {
  scopes: { id: string; help: string }[];
  tokens: McpTokenRow[];
  audit: McpAuditRow[];
  server: { command: string; args: string[] };
  origin: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>(["topology:read", "db.links:read", "backups:read"]);
  const [days, setDays] = useState<(typeof EXPIRY)[number]>(30);
  const [verify, setVerify] = useState<null | { kind: "mint" } | { kind: "renew"; token: McpTokenRow }>(null);
  const [minted, setMinted] = useState<{ token: string; label: string; detail: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [client, setClient] = useState<(typeof CLIENTS)[number]["id"]>("Claude");
  const [revoking, setRevoking] = useState<string | null>(null);

  const expired = tokens.filter((t) => t.expired);
  const file = CLIENTS.find((c) => c.id === client)!.file;
  const config = `// ${file}\n${JSON.stringify(
    { mcpServers: { "dev-tower": { ...server, env: { DT_MCP_TOKEN: "${DT_MCP_TOKEN}", DT_API_URL: origin } } } },
    null,
    2,
  )}`;

  async function copy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied((c) => (c === id ? null : c)), 2000);
  }

  async function mint(proof: StepUpProof) {
    const res = await stepUpRequest<{ token: string }>("/api/tokens", { kind: "MCP", label: name.trim(), scopes: picked, expiresInDays: days }, proof);
    if ("error" in res) return res;
    setVerify(null);
    setMinted({ token: res.data.token, label: name.trim(), detail: `${picked.length} ${picked.length === 1 ? "scope" : "scopes"} · ${days} days` });
    setName("");
    router.refresh();
  }

  async function renew(token: McpTokenRow, proof: StepUpProof) {
    const res = await fetch("/api/tokens", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: token.id, expiresInDays: 30, stepUp: proof }),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<StepUpFailure>;
    if (!res.ok) return { error: data.error ?? "That didn't work. Try again.", lockedUntil: data.lockedUntil };
    setVerify(null);
    router.refresh();
  }

  async function revoke(id: string) {
    setError(undefined);
    const res = await fetch(`/api/tokens?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!res.ok) setError("That token couldn't be revoked. Try again.");
    setRevoking(null);
    router.refresh();
  }

  return (
    <>
      {error && <Alert tone="danger" title={error} />}

      {expired.map((t) => (
        <Alert
          key={t.id}
          tone="danger"
          title={`Token ${t.label} ${t.expiry}`}
          body={
            <>
              {t.refused > 0
                ? `Its agent got this error ${t.refused} ${t.refused === 1 ? "time" : "times"}. Renew it, or revoke it if the agent is gone.`
                : "Renew it, or revoke it if the agent is gone."}
              <Terminal label={`Error the agent gets for ${t.label}`}>
                {`{ "error": "token_expired",\n  "message": "This Dev Tower token expired on ${t.expiredOn}. Ask the account owner to renew it at ${origin}/mcp." }`}
              </Terminal>
            </>
          }
        />
      ))}

      <div className="ui-row ui-wrap" style={{ gap: 16, alignItems: "stretch" }}>
        <Panel title="Create a scoped token" className="ui-grow">
          <div className="ui-col" style={{ gap: 14, padding: 16 }}>
            <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="claude-desktop · MacBook" maxLength={60} />
            <fieldset className="ui-col" style={{ gap: 8, border: 0, margin: 0, padding: 0 }}>
              <legend className="t-label" style={{ marginBottom: 6 }}>Scopes · read only</legend>
              {scopes.map((s) => (
                <label key={s.id} className="ui-row" style={{ gap: 10, alignItems: "flex-start" }}>
                  <input
                    type="checkbox"
                    checked={picked.includes(s.id)}
                    onChange={() => setPicked((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : [...p, s.id]))}
                    style={{ marginTop: 3 }}
                  />
                  <span className="ui-col" style={{ gap: 0 }}>
                    <code className="t-codesm">{s.id}</code>
                    <span className="t-sm c-muted">{s.help}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="ui-col" style={{ gap: 6 }}>
              <span className="t-label" id="mcp-expiry">Expires</span>
              <span className="ui-row" role="group" aria-labelledby="mcp-expiry">
                {EXPIRY.map((d) => (
                  <button key={d} type="button" className={d === days ? "ui-chip is-on" : "ui-chip"} aria-pressed={d === days} onClick={() => setDays(d)}>
                    {d} days
                  </button>
                ))}
              </span>
            </div>
            <span className="ui-row" style={{ gap: 12 }}>
              <Button variant="vault" disabled={name.trim().length < 2 || picked.length === 0} onClick={() => setVerify({ kind: "mint" })}>
                Verify and create token
              </Button>
              <span className="t-sm c-muted">Needs step-up</span>
            </span>
            {minted && (
              <Alert
                tone="vault"
                title="Token created · copy it now"
                body={
                  <>
                    It stays masked here and can&apos;t be shown again. Store it as <code className="t-codesm">DT_MCP_TOKEN</code>.
                    <span className="ui-row" style={{ gap: 8, marginTop: 8 }}>
                      <code className="t-codesm">{minted.token.slice(0, 8)}••••••••••••••••</code>
                      <span className="t-sm c-muted">{minted.detail}</span>
                    </span>
                  </>
                }
                action={
                  <Button size="sm" onClick={() => copy("token", minted.token)}>
                    <span aria-live="polite">{copied === "token" ? "Copied" : "Copy"}</span>
                  </Button>
                }
              />
            )}
          </div>
        </Panel>

        <Panel title="Client config" className="ui-grow">
          <div className="ui-col" style={{ gap: 12, padding: 16 }}>
            <span className="ui-row" role="group" aria-label="MCP client">
              {CLIENTS.map((c) => (
                <button key={c.id} type="button" className={c.id === client ? "ui-chip is-on" : "ui-chip"} aria-pressed={c.id === client} onClick={() => setClient(c.id)}>
                  {c.id}
                </button>
              ))}
            </span>
            <Terminal label={`${client} config`}>{config}</Terminal>
            <span className="ui-row" style={{ gap: 12 }}>
              <Button size="sm" onClick={() => copy("config", config.split("\n").slice(1).join("\n"))}>
                <span aria-live="polite">{copied === "config" ? "Copied" : "Copy config"}</span>
              </Button>
              <span className="t-sm c-muted">The token is read from your environment, never pasted in.</span>
            </span>
          </div>
        </Panel>
      </div>

      <Panel title="Active tokens">
        {tokens.length === 0 ? (
          <p className="t-sm c-muted" style={{ margin: 0, padding: 16 }}>No MCP tokens yet. Create one above; it shows here with its scopes and expiry.</p>
        ) : (
          <ul className="ui-col" style={{ gap: 0, margin: 0, padding: 0, listStyle: "none" }}>
            {tokens.map((t) => (
              <li key={t.id} className="ui-row ui-wrap" style={{ gap: 12, padding: "12px 16px", borderTop: "1px solid var(--line)" }}>
                <span className="ui-col" style={{ gap: 2 }}>
                  <span className="ui-row" style={{ gap: 8 }}>
                    <span className="t-sub">{t.label}</span>
                    {t.expired && <Badge tone="danger">EXPIRED</Badge>}
                  </span>
                  <span className="t-sm c-muted">
                    {t.scopes} · {t.expiry}
                    {t.expired && t.refused > 0 && ` · ${t.refused} ${t.refused === 1 ? "call" : "calls"} refused`} · {t.lastUsed}
                  </span>
                </span>
                <span className="ui-row" style={{ gap: 8, marginLeft: "auto" }}>
                  {revoking === t.id ? (
                    <>
                      <span className="t-sm">Revoke {t.label}? Its agent stops at once.</span>
                      <Button size="sm" onClick={() => setRevoking(null)}>Keep</Button>
                      <Button size="sm" variant="danger" onClick={() => revoke(t.id)}>Revoke</Button>
                    </>
                  ) : (
                    <>
                      {t.expired && <Button size="sm" variant="vault" onClick={() => setVerify({ kind: "renew", token: t })}>Verify and renew</Button>}
                      <Button size="sm" variant="ghost" onClick={() => setRevoking(t.id)}>Revoke</Button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Audit log" actions={<span className="t-sm c-muted">Every MCP call, kept 90 days</span>}>
        {audit.length === 0 ? (
          <p className="t-sm c-muted" style={{ margin: 0, padding: 16 }}>No MCP calls yet. Each call an agent makes shows here, allowed or refused.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="ui-table">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Client</th>
                  <th scope="col">Tool</th>
                  <th scope="col">Arguments</th>
                  <th scope="col">Returned</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((a) => (
                  <tr key={a.id}>
                    <td className="t-codesm">{a.when}</td>
                    <td>{a.client}</td>
                    <td><code className="t-codesm">{a.tool}</code></td>
                    <td className="t-codesm">{a.args}</td>
                    <td className="t-sm">{a.returned}</td>
                    <td><Badge tone={a.result.tone}>{a.result.label}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <StepUpDialog
        open={!!verify}
        onClose={() => setVerify(null)}
        reason={
          verify?.kind === "renew"
            ? `Renewing ${verify.token.label} for 30 days`
            : `Creating MCP token ${name.trim()} with ${picked.length} ${picked.length === 1 ? "scope" : "scopes"} for ${days} days`
        }
        onVerify={(proof) => (verify?.kind === "renew" ? renew(verify.token, proof) : mint(proof))}
      />
    </>
  );
}
