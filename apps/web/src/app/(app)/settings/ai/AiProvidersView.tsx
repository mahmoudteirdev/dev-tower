"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { RedactedText } from "@/components/RedactedText";
import { Alert, Button, Field, Strip, StripList } from "@/components/ui";
import { plural } from "@/components/project-issues";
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

  const noKeys = providers.every((p) => !p.source);

  return (
    <>
      {error && <Alert tone="danger" title={error} />}

      <StripList label="Providers" columns="220px minmax(0, 1fr) auto" narrow="minmax(0, 1fr)">
        {providers.map((p, i) => (
          <Strip key={p.id}>
            <div className="ui-col" style={{ gap: 0 }}>
              <span className="strip-name">{p.name}</span>
              <span className="t-codesm c-muted">{p.model}</span>
            </div>
            <div className="ui-col" style={{ gap: 0 }}>
              {p.source === "vault" ? <span className="t-codesm">{p.prefix}••••••••••••</span> : <span>{p.source === "server" ? "Server key (.env)" : "No key"}</span>}
              {p.isDefault && <span className="t-sm c-ok">Default</span>}
            </div>
            {removing === p.id ? (
              <div className="strip-full ui-row ui-wrap" style={{ gap: 8 }}>
                <span style={{ marginRight: "auto" }}>Remove the {p.name} key?</span>
                <Button size="sm" onClick={() => setRemoving(null)}>Keep</Button>
                <Button size="sm" variant="danger" loading={busy} onClick={async () => (await call("DELETE", undefined, `?provider=${p.id}`)) && setRemoving(null)}>
                  Remove
                </Button>
              </div>
            ) : editing !== p.id && (
              <span className="ui-row ui-wrap strip-end">
                {p.source === "vault" && !p.isDefault && (
                  <Button size="sm" disabled={busy} onClick={() => call("PATCH", { provider: p.id, isDefault: true })} aria-label={`Make ${p.name} the default`}>Make default</Button>
                )}
                <Button size="sm" variant={noKeys && i === 0 ? "primary" : undefined} onClick={() => open(p)} aria-label={`${p.source === "vault" ? "Replace the" : p.source === "server" ? "Use my own" : "Add a"} ${p.name} key`}>
                  {p.source === "vault" ? "Replace" : p.source === "server" ? "Use my own key" : "Add key"}
                </Button>
                {p.source === "vault" && <Button size="sm" variant="ghost" onClick={() => setRemoving(p.id)} aria-label={`Remove the ${p.name} key`}>Remove</Button>}
              </span>
            )}
            {editing === p.id && (
              <form className="strip-full ui-col" style={{ gap: 12, maxWidth: 480, paddingBlock: 8 }} onSubmit={(e) => save(e, p.id)}>
                <Field label={`${p.name} API key`} type="password" pasteOnly value={key} onChange={(e) => setKey(e.target.value)} placeholder={p.hint} help="Paste it. It can't be shown again." />
                <Field label="Model (optional)" value={model} onChange={(e) => setModel(e.target.value)} placeholder={p.model} spellCheck={false} />
                <span className="ui-row" style={{ gap: 8 }}>
                  <Button type="submit" variant="primary" loading={busy} loadingLabel="Saving…" disabled={!key.trim()}>Save key</Button>
                  <Button variant="ghost" onClick={() => { setEditing(null); setKey(""); }}>Cancel</Button>
                </span>
              </form>
            )}
          </Strip>
        ))}
      </StripList>

      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">Secret Redactor</h2>
        <p style={{ margin: 0, maxWidth: "75ch" }}>
          Before any request leaves Dev Tower, values from your vault, connection strings and known token formats are replaced with{" "}
          <span className="dt-redact">REDACTED:KEY</span>. If a vault value is still in the request after that, nothing is sent. It can&apos;t be turned off.
        </p>
        <p className="c-muted" style={{ margin: 0 }}>
          Last 30 days: {plural(requests, "request")}, {plural(redacted, "value")} redacted.
        </p>
        <div className="ui-row ui-wrap" style={{ gap: 12, marginTop: 8 }}>
          <h3 className="t-sub" style={{ margin: 0 }}>Try it on sample text</h3>
          <span className="ui-row" role="group" aria-label="Sample text">
            <button type="button" className={showOriginal ? "ui-chip" : "ui-chip is-on"} aria-pressed={!showOriginal} onClick={() => setShowOriginal(false)}>What&apos;s sent</button>
            <button type="button" className={showOriginal ? "ui-chip is-on" : "ui-chip"} aria-pressed={showOriginal} onClick={() => setShowOriginal(true)}>What you typed</button>
          </span>
        </div>
        <p className="t-codesm" style={{ margin: 0, padding: 16, borderRadius: "var(--radius-sm)", background: "var(--surface-sunken)", overflowWrap: "anywhere" }}>
          {showOriginal ? sample.original : <RedactedText text={sample.redacted} />}
        </p>
      </section>
    </>
  );
}
