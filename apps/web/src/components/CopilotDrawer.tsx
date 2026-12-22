"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { ChatText, PaperPlaneRight, X } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { RedactedText } from "@/components/RedactedText";
import { Alert, Badge, IconButton } from "@/components/ui";
import type { CopilotMetadata } from "@/lib/ai-keys";

export type CopilotProvider = { id: string; name: string };
type CopilotMessage = UIMessage<CopilotMetadata>;

/** What each Copilot tool reads, for the "Read" line under an answer. */
const SOURCES: Record<string, string> = {
  listProjects: "projects",
  findProjectsByDatabaseHost: "database links",
  getBackupStatusSummary: "backup runs",
};
const NAMES: Record<string, string> = { anthropic: "Claude", google: "Gemini", openai: "OpenAI" };

const transport = new DefaultChatTransport<CopilotMessage>({ api: "/api/ai/chat" });

function sourcesOf(m: CopilotMessage) {
  const read = m.parts.filter((p) => p.type.startsWith("tool-")).map((p) => SOURCES[p.type.slice(5)] ?? p.type.slice(5));
  return [...new Set(read)];
}

/** Copilot drawer: slides in from the right, keeps the chat while closed. Esc closes it. */
export function CopilotDrawer({ id, open, onClose, providers }: { id: string; open: boolean; onClose: () => void; providers: CopilotProvider[] }) {
  const [provider, setProvider] = useState(providers[0]?.id);
  const [prompt, setPrompt] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { messages, sendMessage, status, error } = useChat<CopilotMessage>({ transport });
  const busy = status === "streaming" || status === "submitted";
  const chosen = providers.some((p) => p.id === provider) ? provider : providers[0]?.id;

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = prompt.trim();
    if (!text || busy || !chosen) return;
    setPrompt("");
    // The provider travels with each message, so switching chips takes effect at once.
    await sendMessage({ text }, { body: { provider: chosen } });
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
    }
  }

  return (
    <aside id={id} className="ui-drawer" aria-label="AI Copilot" hidden={!open} onKeyDown={onKeyDown}>
      <div className="dt-panel-head" style={{ background: "var(--surface-raised)" }}>
        <ChatText className="dt-icon" aria-hidden />
        <h2 className="dt-panel-title">Copilot</h2>
        <IconButton label="Close Copilot" icon={<X className="dt-icon" aria-hidden />} onClick={onClose} />
      </div>

      <div className="ui-row ui-wrap" style={{ padding: "12px 16px", borderBottom: "1px solid var(--line)" }}>
        <div className="ui-row" role="group" aria-label="Model provider">
          {providers.map((p) => (
            <button
              key={p.id}
              type="button"
              className={p.id === chosen ? "ui-chip is-on" : "ui-chip"}
              aria-pressed={p.id === chosen}
              onClick={() => setProvider(p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
        <span style={{ marginLeft: "auto" }}>
          <Badge tone="vault">SECRETS REDACTED</Badge>
        </span>
      </div>

      <div className="dt-chat" style={{ flex: 1, overflow: "auto" }} aria-live="polite">
        {providers.length === 0 && (
          <Alert
            tone="vault"
            title="Add a model key to use Copilot"
            body="Bring your own Claude, Gemini or OpenAI key. It's sealed in your vault."
            action={<Link className="dt-btn dt-btn-sm" href="/settings/ai" onClick={onClose}>AI providers</Link>}
          />
        )}
        {providers.length > 0 && messages.length === 0 && (
          <p className="t-sm c-muted">
            Ask which projects share a database, which ones have .env drift, or why a backup failed. Secret values
            are redacted before anything leaves.
          </p>
        )}
        {messages.map((m, i) => {
          if (m.role === "user") {
            // Once the answer starts, show the question exactly as it was sent: redacted.
            const sent = messages[i + 1]?.metadata?.sent;
            return (
              <div key={m.id} className="dt-msg dt-msg-user">
                {sent != null ? <RedactedText text={sent} /> : m.parts.map((part, j) => (part.type === "text" ? <span key={j}>{part.text}</span> : null))}
              </div>
            );
          }
          const meta = m.metadata;
          const read = sourcesOf(m);
          return (
            <div key={m.id} className="dt-msg dt-msg-bot">
              <div className="dt-msg-who">Copilot · {NAMES[meta?.provider ?? ""] ?? "AI"}</div>
              {m.parts.map((part, j) =>
                part.type === "text" ? (
                  <p key={j} style={{ whiteSpace: "pre-wrap", margin: 0 }}>
                    <RedactedText text={part.text} />
                  </p>
                ) : null,
              )}
              {meta && (
                <div className="dt-msg-foot">
                  {meta.redacted === 0 ? "Nothing to redact" : `${meta.redacted} ${meta.redacted === 1 ? "value" : "values"} redacted`}
                  {meta.keys.length > 0 && ` (${meta.keys.join(", ")})`}
                  {read.length > 0 && ` · Read: ${read.join(", ")}`}
                </div>
              )}
            </div>
          );
        })}
        {error && (
          <Alert
            tone="danger"
            title="Copilot couldn't answer"
            body={errorText(error.message)}
          />
        )}
      </div>

      <form className="ui-row" style={{ padding: "12px 16px", borderTop: "1px solid var(--line)" }} onSubmit={send}>
        <input
          ref={inputRef}
          className="dt-input ui-grow"
          placeholder="Ask about projects, diffs, backups"
          aria-label="Ask Copilot"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <button type="submit" className="dt-btn dt-btn-primary" aria-label="Send" disabled={busy || !prompt.trim() || !chosen}>
          <PaperPlaneRight className="dt-icon" aria-hidden />
        </button>
      </form>
    </aside>
  );
}

/** The route answers errors as JSON; show its sentence, not the raw body. */
function errorText(message: string) {
  try {
    return (JSON.parse(message) as { error?: string }).error ?? message;
  } catch {
    return message || "Try again in a moment.";
  }
}
