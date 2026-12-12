"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import {
  Bot,
  Cpu,
  Database,
  HardDriveDownload,
  KeyRound,
  LayoutDashboard,
  Network,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Command Center", icon: LayoutDashboard },
  { href: "/graph", label: "Dependency Graph", icon: Network },
  { href: "/projects/mahmoud-dev", label: "Env Vault & Diff", icon: KeyRound },
  { href: "/backups", label: "Backups (S3 & Drive)", icon: HardDriveDownload },
  { href: "/mcp", label: "MCP Server Hub", icon: Cpu },
  { href: "/settings/security", label: "Passkey & 2FA Gate", icon: ShieldCheck },
];

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [aiOpen, setAiOpen] = useState(false);
  const [provider, setProvider] = useState<"anthropic" | "google" | "openai">("anthropic");
  const [promptInput, setPromptInput] = useState("");

  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/ai/chat",
      body: { provider },
    }),
  });

  const isBusy = status === "streaming" || status === "submitted";

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = promptInput.trim();
    if (!trimmed || isBusy) return;
    setPromptInput("");
    await sendMessage({ text: trimmed });
  };

  return (
    <div className="flex min-h-screen bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]">
      {/* Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] lg:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-[var(--color-border-subtle)] px-4">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--color-accent-primary)]/20 text-[var(--color-accent-primary)]">
            <Database className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">Dev Tower</span>
          <span className="ml-auto rounded border border-[var(--color-status-healthy)]/40 bg-[var(--color-status-healthy)]/10 px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-status-healthy)]">
            AAL2
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-[var(--radius-control)] px-3 py-2 text-sm transition-colors ${
                  active
                    ? "bg-[var(--color-bg-elevated)] text-[var(--color-text-primary)] border border-[var(--color-border-strong)]"
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-elevated)]/60 hover:text-[var(--color-text-primary)]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--color-border-subtle)] p-3 text-xs text-[var(--color-text-muted)]">
          <div className="flex items-center gap-2 text-[var(--color-status-healthy)]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Passkey + 2FA Enforced</span>
          </div>
          <p className="mt-1">Zero-Bypass Policy Active</p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-6">
          <div>
            <h1 className="text-sm font-semibold text-[var(--color-text-primary)]">{title}</h1>
            {subtitle && (
              <p className="text-xs text-[var(--color-text-secondary)]">{subtitle}</p>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] px-3 py-1.5 text-xs text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)]"
            >
              Sign In / Gate
            </Link>
            <button
              type="button"
              onClick={() => setAiOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--color-accent-primary)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-accent-hover)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Copilot
            </button>
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>

      {/* Built-in AI Copilot Slide-over Drawer */}
      {aiOpen && (
        <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] px-4 py-3">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-[var(--color-entity-ai)]" />
              <span className="text-sm font-semibold">AI Copilot (Vercel AI SDK)</span>
            </div>
            <button
              type="button"
              onClick={() => setAiOpen(false)}
              className="rounded p-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-elevated)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-4 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[var(--color-status-redacted)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Secrets Redacted (0 raw keys sent)
            </span>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as "anthropic" | "google" | "openai")}
              className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
            >
              <option value="anthropic">Claude (Anthropic)</option>
              <option value="google">Gemini (Google)</option>
              <option value="openai">GPT (OpenAI)</option>
            </select>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {messages.length === 0 && (
              <div className="rounded-[var(--radius-card)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] p-3 text-xs text-[var(--color-text-secondary)]">
                Ask me anything about your infrastructure, e.g.:
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>Which projects share the Neon US-East database?</li>
                  <li>Any projects missing .env in .gitignore?</li>
                  <li>Why did daleel&apos;s backup fail?</li>
                </ul>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-[var(--radius-card)] p-3 text-xs leading-relaxed ${
                  m.role === "user"
                    ? "ml-8 bg-[var(--color-accent-primary)]/20 border border-[var(--color-accent-primary)]/40"
                    : "mr-4 bg-[var(--color-bg-elevated)] border border-[var(--color-border-subtle)]"
                }`}
              >
                <div className="mb-1 text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                  {m.role}
                </div>
                {m.parts.map((part, idx) =>
                  part.type === "text" ? (
                    <p key={idx} className="whitespace-pre-wrap">
                      {part.text}
                    </p>
                  ) : null,
                )}
              </div>
            ))}

            {error && (
              <div className="rounded-[var(--radius-card)] border border-[var(--color-status-critical)]/50 bg-[var(--color-status-critical)]/10 p-3 text-xs text-[var(--color-status-critical)]">
                {error.message || "Sign in with Passkey + 2FA and set your AI API key to chat."}
              </div>
            )}
          </div>

          <form
            onSubmit={handleSend}
            className="flex items-center gap-2 border-t border-[var(--color-border-subtle)] p-3"
          >
            <input
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="Ask about DB links, .env drift, backups..."
              className="flex-1 rounded-[var(--radius-control)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isBusy}
              className="rounded-[var(--radius-control)] bg-[var(--color-accent-primary)] p-2 text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </aside>
      )}
    </div>
  );
}
