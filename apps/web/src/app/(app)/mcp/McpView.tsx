"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { StepUpDialog, stepUpRequest, type StepUpFailure, type StepUpProof } from "@/components/StepUpDialog";
import { Alert, Badge, Button, Field, Pager, Strip, StripList, Terminal, usePages } from "@/components/ui";
import { LIST_CAP } from "@/lib/format";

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
  repo,
  origin,
}: {
  scopes: { id: string; help: string }[];
  tokens: McpTokenRow[];
  audit: McpAuditRow[];
  /** Where the repository is on this computer, when the server knows. */
  repo: string | null;
  origin: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const calls = usePages(audit);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>(["topology:read", "db.links:read", "backups:read"]);
  const [days, setDays] = useState<(typeof EXPIRY)[number]>(30);
  const [verify, setVerify] = useState<null | { kind: "mint" } | { kind: "renew"; token: McpTokenRow }>(null);
  const [minted, setMinted] = useState<{ token: string; label: string; detail: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [client, setClient] = useState<(typeof CLIENTS)[number]["id"]>("Claude");
  const [revoking, setRevoking] = useState<string | null>(null);

  const file = CLIENTS.find((c) => c.id === client)!.file;
  const config = `// ${file}\n${JSON.stringify(
    { mcpServers: { "dev-tower": { command: "node", args: [`${repo ?? "<path to dev-tower>"}/packages/mcp/src/index.ts`], env: { DT_MCP_TOKEN: "${DT_MCP_TOKEN}", DT_API_URL: origin } } } },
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
    setMinted({ token: res.data.token, label: name.trim(), detail: `${picked.length} ${picked.length === 1 ? "scope" : "scopes"}, ${days} days` });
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

      {tokens.length > 0 && (
        <StripList label="Tokens" columns="minmax(0, 1fr) minmax(0, 2fr) 240px" narrow="minmax(0, 1fr)">
          {tokens.map((t) => (
            <Strip key={t.id} tone={t.expired ? "danger" : undefined}>
              <span className="strip-name">{t.label}</span>
              <div className="ui-col" style={{ gap: 0 }}>
                <span style={{ fontWeight: t.expired ? 600 : undefined }}>
                  {t.expiry[0]!.toUpperCase() + t.expiry.slice(1)}, {t.lastUsed}
                  {t.expired && t.refused > 0 && `. ${t.refused} ${t.refused === 1 ? "call" : "calls"} refused since`}
                </span>
                <span className="t-sm c-muted">Reads {t.scopes}</span>
                {t.expired && (
                  <details className="t-sm">
                    <summary>The error its agent gets</summary>
                    <pre style={{ margin: 0, whiteSpace: "pre-wrap", font: "13px/20px var(--font-mono)" }}>
                      {`{ "error": "token_expired",\n  "message": "This Dev Tower token expired on ${t.expiredOn}. Ask the account owner to renew it at ${origin}/mcp." }`}
                    </pre>
                  </details>
                )}
              </div>
              <span className="ui-row ui-wrap strip-end">
                {revoking === t.id ? (
                  <>
                    <span className="t-sm">Revoke {t.label}? Its agent stops at once.</span>
                    <Button size="sm" onClick={() => setRevoking(null)}>Keep</Button>
                    <Button size="sm" variant="danger" onClick={() => revoke(t.id)}>Revoke</Button>
                  </>
                ) : (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setRevoking(t.id)} aria-label={`Revoke ${t.label}`}>Revoke</Button>
                    {t.expired && <Button size="sm" variant="lock" onClick={() => setVerify({ kind: "renew", token: t })}>Verify and renew</Button>}
                  </>
                )}
              </span>
            </Strip>
          ))}
        </StripList>
      )}

      <div className="ui-grid2" style={{ gap: "32px 48px" }}>
        <section className="ui-col" style={{ gap: 16 }}>
          <h2 className="t-heading">Create a token</h2>
          <div className="ui-col" style={{ gap: 16 }}>
            <Field label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Claude on my MacBook" maxLength={60} />
            <fieldset className="ui-col" style={{ gap: 8, border: 0, margin: 0, padding: 0 }}>
              <legend className="t-label" style={{ marginBottom: 6 }}>What it can read</legend>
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
            <span>
              <Button variant="lock" disabled={name.trim().length < 2 || picked.length === 0} onClick={() => setVerify({ kind: "mint" })}>
                Verify and create token
              </Button>
            </span>
            {minted && (
              <Alert
                tone="lock"
                title="Token created, copy it now"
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
        </section>

        <section className="ui-col" style={{ gap: 16 }}>
          <h2 className="t-heading">Connect your agent</h2>
          <div className="ui-col" style={{ gap: 12 }}>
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
            {!repo && (
              <p className="t-sm" style={{ margin: 0 }}>
                Replace <code className="t-codesm">&lt;path to dev-tower&gt;</code> with the folder of your copy of the repository, after running <code className="t-codesm">pnpm install</code> in it.
              </p>
            )}
          </div>
        </section>
      </div>

      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">What agents asked for</h2>
        {audit.length === 0 ? (
          <p className="t-body c-muted" style={{ margin: 0 }}>No MCP calls yet. Each call an agent makes shows here for 90 days, allowed or refused.</p>
        ) : (
          <>
            <div className="ui-scroll">
              <table className="ui-table is-strips" role="table" aria-label="MCP calls">
                <thead role="rowgroup">
                  <tr role="row">
                    <th role="columnheader">Tool</th>
                    <th role="columnheader">Time</th>
                    <th role="columnheader">Client</th>
                    <th role="columnheader">Arguments</th>
                    <th role="columnheader">Returned</th>
                    <th role="columnheader">Result</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {calls.rows.map((a) => (
                    <tr key={a.id} role="row">
                      <td role="cell"><code className="t-codesm">{a.tool}</code></td>
                      <td role="cell" className="c-muted">{a.when}</td>
                      <td role="cell">{a.client}</td>
                      <td role="cell" data-label="Arguments"><code className="t-codesm" style={{ overflowWrap: "anywhere" }}>{a.args}</code></td>
                      <td role="cell" data-label="Returned">{a.returned}</td>
                      <td role="cell"><Badge tone={a.result.tone}>{a.result.label}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager {...calls.pager} label="MCP calls" cap={LIST_CAP} />
            <span className="t-sm c-muted">Every call is kept for 90 days.</span>
          </>
        )}
      </section>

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
