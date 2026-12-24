"use client";

import { X } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, use, useRef, useState, type ReactNode } from "react";
import { Alert, Button, IconButton, WorkspaceSwitcher } from "@/components/ui";
import { startBackup } from "@/lib/start-backup";
import { CommandPalette, type Command } from "./CommandPalette";
import type { CopilotDrawer, CopilotProvider } from "./CopilotDrawer";

interface NavItem {
  href: string;
  label: string;
  /** Path prefix that marks this item active; defaults to href. */
  section?: string;
}

const NAV: NavItem[] = [
  { href: "/", label: "Overview" },
  { href: "/alerts", label: "Alerts" },
  { href: "/graph", label: "Graph" },
  { href: "/projects", label: "Projects" },
  { href: "/backups", label: "Backups" },
  { href: "/costs", label: "Costs" },
  { href: "/mcp", label: "MCP" },
  { href: "/settings/team", label: "Settings", section: "/settings" },
];

const GO_TO: Command[] = [
    ["Command Center", "/"],
    ["Dependency graph", "/graph"],
    ["All projects", "/projects"],
    ["Backups", "/backups"],
    ["Alerts", "/alerts"],
    ["MCP hub", "/mcp"],
    ["Costs", "/costs"],
    ["Team & workspaces", "/settings/team"],
    ["Billing", "/settings/billing"],
    ["Account settings", "/settings/account"],
    ["Security settings", "/settings/security"],
    ["Backup storage", "/settings/storage"],
].map(([label, href]) => ({ group: "Go to", label: label!, href: href! }));

function isActive(pathname: string, item: NavItem) {
  const base = item.section ?? item.href;
  return base === "/" ? pathname === "/" : pathname === base || pathname.startsWith(`${base}/`);
}

/** How many things on this page need you, once it's known. Nothing when it's zero. */
function NavCount({ counts, href }: { counts: Promise<Record<string, number>>; href: string }) {
  const n = use(counts)[href];
  if (!n) return null;
  return (
    <span className="ui-nav-count">
      {n}
      <span className="ui-sr-only"> {n === 1 ? "needs" : "need"} you</span>
    </span>
  );
}

function initials(name: string, email: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length ? words.slice(0, 2).map((w) => w[0]) : [email[0]];
  return letters.join("").toUpperCase();
}

export interface AppShellProps {
  account: { name: string; email: string };
  /** The workspace the app is showing, the user's plan and how many workspaces they're in. */
  workspace?: { name: string; plan: string; count: number };
  /** The workspace's projects, for the palette. */
  projects?: { name: string; slug: string }[];
  /** Model providers the person has a key for, default first. */
  copilot?: CopilotProvider[];
  /** How many things need the person, by nav href. */
  counts?: Promise<Record<string, number>>;
  /** The scan command to copy. Left out for client viewers, who can't scan or back up. */
  scan?: string;
  /**
   * Below AAL2 (the security gate): nav items show but are locked, and the
   * top bar leaves out search, Copilot and account.
   */
  locked?: boolean;
  children: ReactNode;
}

/**
 * Sidebar shell: skip link, sidebar (brand, workspace switcher, nav), top bar
 * (search, Copilot, account) and one content column capped at 1320px. Below
 * 900px the sidebar becomes a scrollable strip (dt.css). Rendered once by the
 * (app) layout so Copilot keeps its chat across pages; pages add a PageHeader.
 */
export function AppShell({ account, workspace, projects = [], copilot = [], counts, scan, locked, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const actions: Command[] = scan
    ? [
        {
          group: "Actions",
          label: "Run backup now",
          run: async () => {
            const { error } = await startBackup();
            if (error) return error;
            router.push("/backups");
            router.refresh();
          },
        },
        {
          group: "Actions",
          label: "Copy dt scan",
          run: async () => {
            await navigator.clipboard.writeText(scan);
            return "Copied. Run it on the computer with your projects.";
          },
        },
      ]
    : [];
  const commands: Command[] = [
    ...GO_TO,
    ...actions,
    ...projects.map((p) => ({ group: "Projects", label: p.name, href: `/projects/${p.slug}` })),
  ];
  const [copilotOpen, setCopilotOpen] = useState(false);
  const copilotButton = useRef<HTMLButtonElement>(null);
  // Loaded on the first open: the chat library is large and most visits never use it.
  const [Copilot, setCopilot] = useState<typeof CopilotDrawer | null>(null);
  const [copilotFailed, setCopilotFailed] = useState(false);

  async function openCopilot() {
    setCopilotOpen(true);
    if (Copilot) return;
    setCopilotFailed(false);
    try {
      const loaded = await import("./CopilotDrawer");
      setCopilot(() => loaded.CopilotDrawer);
    } catch {
      setCopilotFailed(true);
    }
  }

  function closeCopilot() {
    setCopilotOpen(false);
    copilotButton.current?.focus();
  }

  return (
    <div className="ui-shell">
      <a className="ui-skip" href="#main">
        Skip to content
      </a>

      <nav className="ui-side" aria-label="Primary">
        <div className="ui-brand">
          <span className="ui-brand-mark" aria-hidden />
          Dev Tower
        </div>
        {workspace && <WorkspaceSwitcher workspace={workspace.name} plan={workspace.plan} count={workspace.count} />}
        {NAV.map((item) => {
          const active = isActive(pathname, item);
          if (locked) {
            return (
              <span key={item.href} className="ui-nav is-locked" aria-disabled="true">
                {item.label}
                <span className="ui-sr-only"> (locked)</span>
              </span>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              className={active ? "ui-nav is-active" : "ui-nav"}
              aria-current={active ? "page" : undefined}
            >
              {item.label}
              {counts && (
                <Suspense>
                  <NavCount counts={counts} href={item.href} />
                </Suspense>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="ui-main">
        <header className="ui-top">
          {!locked && <CommandPalette commands={commands} />}
          <span className="ui-grow" />
          {!locked && (
            <>
              <Button
                ref={copilotButton}
                aria-expanded={copilotOpen}
                aria-controls="copilot"
                onClick={() => (copilotOpen ? closeCopilot() : openCopilot())}
              >
                Copilot
              </Button>
              <Link href="/settings/account" className="ui-avatar" aria-label={`Account: ${account.name || account.email}`}>
                {initials(account.name, account.email)}
              </Link>
            </>
          )}
        </header>

        <main id="main" className="ui-content" tabIndex={-1}>
          {children}
        </main>
      </div>

      {Copilot ? (
        <Copilot id="copilot" open={copilotOpen} onClose={closeCopilot} providers={copilot} />
      ) : copilotOpen && (
        <aside id="copilot" className="ui-drawer" aria-label="AI Copilot" onKeyDown={(e) => e.key === "Escape" && closeCopilot()}>
          <div className="dt-panel-head">
            <h2 className="dt-panel-title">Copilot</h2>
            <IconButton label="Close Copilot" icon={<X className="dt-icon" aria-hidden />} onClick={closeCopilot} />
          </div>
          <div className="dt-chat" aria-live="polite">
            {copilotFailed ? (
              <Alert
                tone="danger"
                title="Copilot couldn't load"
                body="Check your connection, then reload the page."
                action={<Button size="sm" onClick={() => window.location.reload()}>Reload</Button>}
              />
            ) : (
              <p className="t-sm c-muted">Loading…</p>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
