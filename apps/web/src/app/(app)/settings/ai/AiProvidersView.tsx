"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { RedactedText } from "@/components/RedactedText";
import { Alert, Badge, Button, Field, Panel } from "@/components/ui";
import type { AiProviderRow } from "@/lib/ai-keys";

export function AiProvidersView({
  providers,
  requests,
  redacted,
  sample,
}: {
  providers: AiProviderRow[];
  requests: number;
  redacted: number;
  sample: { original: string; redacted: string };
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [key, setKey] = useState("");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);

  async function call(method: "POST" | "PATCH" | "DELETE", body?: object, query = "") {
    setError(undefined);
    setBusy(true);
    const res = await fetch(`/api/ai/keys${query}`, {
      method,
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    setBusy(false);
    if (!res.ok) {
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't work. Try again.");
      return false;
    }
    router.refresh();
    return true;
  }

  function open(p: AiProviderRow) {
    setEditing(p.id);
    setRemoving(null);
    setKey("");
    setModel(p.source === "vault" ? p.model : "");
  }

  async function save(e: FormEvent, provider: string) {
    e.preventDefault();
    if (await call("POST", { provider, key, modelId: model.trim() || undefined })) {
      setEditing(null);
      setKey("");
    }
  }

  return (
    <>
      {error && <Alert tone="danger" title={error} />}

      <Panel title="Providers" actions={<span className="t-sm c-muted">Keys are encrypted in your vault and never shown again</span>}>
        <ul className="ui-col" style={{ gap: 0, margin: 0, padding: 0, listStyle: "none" }}>
          {providers.map((p) => (
            <li key={p.id} style={{ padding: 16, borderTop: "1px solid var(--line)" }}>
              <div className="ui-row ui-wrap" style={{ gap: 12 }}>
                <span className="ui-col" style={{ gap: 2, minWidth: 180 }}>
                  <span className="t-sub">{p.name}</span>
                  <span className="t-codesm c-muted">{p.model}</span>
                </span>
                <span className="t-codesm" style={{ minWidth: 160 }}>
                  {p.source === "vault" ? `${p.prefix}••••••••••••` : p.source === "server" ? "Server key (.env)" : <span className="c-muted">No key</span>}
                </span>
                {p.isDefault && <Badge tone="ok">Default</Badge>}
                <span className="ui-row" style={{ gap: 8, marginLeft: "auto" }}>
                  {removing === p.id ? (
                    <>
                      <span className="t-sm">Remove the {p.name} key?</span>
                      <Button size="sm" onClick={() => setRemoving(null)}>Keep</Button>
                      <Button size="sm" variant="danger" loading={busy} onClick={async () => (await call("DELETE", undefined, `?provider=${p.id}`)) && setRemoving(null)}>
                        Remove
                      </Button>
                    </>
                  ) : (
                    <>
                      {p.source === "vault" && !p.isDefault && (
                        <Button size="sm" disabled={busy} onClick={() => call("PATCH", { provider: p.id, isDefault: true })}>Make default</Button>
                      )}
                      <Button size="sm" variant={p.source ? undefined : "primary"} onClick={() => open(p)}>
                        {p.source === "vault" ? "Replace" : p.source === "server" ? "Use my own key" : "Add key"}
                      </Button>
                      {p.source === "vault" && <Button size="sm" variant="ghost" onClick={() => setRemoving(p.id)}>Remove</Button>}
                    </>
                  )}
                </span>
              </div>
              {editing === p.id && (
                <form className="ui-col" style={{ gap: 12, marginTop: 12, maxWidth: 480 }} onSubmit={(e) => save(e, p.id)}>
                  <Field label={`${p.name} API key`} type="password" pasteOnly value={key} onChange={(e) => setKey(e.target.value)} placeholder={p.hint} help="Paste it. It's sealed with your vault key and can't be shown again." />
                  <Field label="Model (optional)" value={model} onChange={(e) => setModel(e.target.value)} placeholder={p.model} spellCheck={false} />
                  <span className="ui-row" style={{ gap: 8 }}>
                    <Button type="submit" variant="primary" size="sm" loading={busy} loadingLabel="Saving…" disabled={!key.trim()}>Save key</Button>
                    <Button size="sm" onClick={() => { setEditing(null); setKey(""); }}>Cancel</Button>
                  </span>
                </form>
              )}
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Secret Redactor" actions={<Badge tone="vault">ON</Badge>}>
        <div className="ui-col" style={{ gap: 12, padding: 16 }}>
          <p className="t-sm" style={{ margin: 0 }}>
            Before any request leaves Dev Tower, values from your vault, connection strings and known token formats are replaced with{" "}
            <span className="dt-redact">REDACTED:KEY</span>. If a vault value is still in the request after that, nothing is sent.
          </p>
          <p className="t-sm c-muted" style={{ margin: 0 }}>
            It can&apos;t be turned off. Last 30 days: {requests} {requests === 1 ? "request" : "requests"}, {redacted}{" "}
            {redacted === 1 ? "value" : "values"} redacted, 0 sent.
          </p>
          <div className="ui-col" style={{ gap: 8 }}>
            <span className="ui-row" style={{ gap: 8 }}>
              <span className="t-sub">Try the redactor</span>
              <span className="ui-row" role="group" aria-label="Sample text" style={{ marginLeft: "auto" }}>
                <button type="button" className={showOriginal ? "ui-chip" : "ui-chip is-on"} aria-pressed={!showOriginal} onClick={() => setShowOriginal(false)}>What&apos;s sent</button>
                <button type="button" className={showOriginal ? "ui-chip is-on" : "ui-chip"} aria-pressed={showOriginal} onClick={() => setShowOriginal(true)}>What you typed</button>
              </span>
            </span>
            <p className="t-codesm" style={{ margin: 0, padding: 12, borderRadius: 8, background: "var(--surface-raised)", overflowWrap: "anywhere" }}>
              {showOriginal ? sample.original : <RedactedText text={sample.redacted} />}
            </p>
            <span className="t-sm c-muted">Sample text only, not from your vault.</span>
          </div>
        </div>
      </Panel>
    </>
  );
}
