"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Send, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Alert, Badge, IconButton } from "@/components/ui";

const PROVIDERS = [
  { id: "anthropic", label: "Claude" },
  { id: "google", label: "Gemini" },
  { id: "openai", label: "OpenAI" },
] as const;

type ProviderId = (typeof PROVIDERS)[number]["id"];

const transport = new DefaultChatTransport({ api: "/api/ai/chat" });

/** Copilot drawer: slides in from the right, keeps the chat while closed. Esc closes it. */
export function CopilotDrawer({ id, open, onClose }: { id: string; open: boolean; onClose: () => void }) {
  const [provider, setProvider] = useState<ProviderId>("anthropic");
  const [prompt, setPrompt] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { messages, sendMessage, status, error } = useChat({ transport });
  const busy = status === "streaming" || status === "submitted";
  const providerLabel = PROVIDERS.find((p) => p.id === provider)!.label;

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const text = prompt.trim();
    if (!text || busy) return;
    setPrompt("");
    // The provider travels with each message, so switching chips takes effect at once.
    await sendMessage({ text }, { body: { provider } });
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
        <Sparkles className="dt-icon" aria-hidden />
        <h2 className="dt-panel-title">Copilot</h2>
        <IconButton label="Close Copilot" icon={<X className="dt-icon" aria-hidden />} onClick={onClose} />
      </div>

      <div className="ui-row ui-wrap" style={{ padding: "12px 16px", borderBottom: "1px solid var(--line)" }}>
        <div className="ui-row" role="group" aria-label="Model provider">
          {PROVIDERS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={p.id === provider ? "ui-chip is-on" : "ui-chip"}
              aria-pressed={p.id === provider}
              onClick={() => setProvider(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <span style={{ marginLeft: "auto" }}>
          <Badge tone="vault">SECRETS REDACTED</Badge>
        </span>
      </div>

      <div className="dt-chat" style={{ flex: 1, overflow: "auto" }} aria-live="polite">
        {messages.length === 0 && (
          <p className="t-sm c-muted">
            Ask which projects share a database, which ones have .env drift, or why a backup failed. Secret values
            are redacted before anything leaves.
          </p>
        )}
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="dt-msg dt-msg-user">
              {m.parts.map((part, i) => (part.type === "text" ? <span key={i}>{part.text}</span> : null))}
            </div>
          ) : (
            <div key={m.id} className="dt-msg dt-msg-bot">
              <div className="dt-msg-who">Copilot · {providerLabel}</div>
              {m.parts.map((part, i) =>
                part.type === "text" ? (
                  <p key={i} style={{ whiteSpace: "pre-wrap", margin: 0 }}>
                    {part.text}
                  </p>
                ) : null,
              )}
            </div>
          ),
        )}
        {error && (
          <Alert
            tone="danger"
            title="Copilot couldn't answer"
            body={error.message || "Sign in with Passkey and 2FA, and add an AI provider key in Settings."}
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
        <button type="submit" className="dt-btn dt-btn-primary" aria-label="Send" disabled={busy || !prompt.trim()}>
          <Send className="dt-icon" aria-hidden />
        </button>
      </form>
    </aside>
  );
}
