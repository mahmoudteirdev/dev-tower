"use client";

import {
  Cpu,
  FolderGit2,
  HardDriveDownload,
  LayoutDashboard,
  Lock,
  Network,
  Settings,
  Sparkles,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Badge, Button, WorkspaceSwitcher } from "@/components/ui";
import { DEMO_ACCOUNT } from "@/lib/mock-workspace";
import { CommandPalette, type Command } from "./CommandPalette";
import { CopilotDrawer, type CopilotProvider } from "./CopilotDrawer";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Path prefix that marks this item active; defaults to href. */
  section?: string;
}

const NAV: NavItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/graph", label: "Graph", icon: Network },
  { href: "/projects", label: "Projects", icon: FolderGit2 },
  { href: "/backups", label: "Backups", icon: HardDriveDownload },
  { href: "/costs", label: "Costs", icon: Wallet },
  { href: "/mcp", label: "MCP", icon: Cpu },
  { href: "/settings/team", label: "Settings", icon: Settings, section: "/settings" },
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
].map(([label, href]) => ({ group: "Go to", label: label!, href: href!, kind: "go" as const }));

function isActive(pathname: string, item: NavItem) {
  const base = item.section ?? item.href;
  return base === "/" ? pathname === "/" : pathname === base || pathname.startsWith(`${base}/`);
}

/** Page name for the top bar: the palette's label for the route, else the path itself. */
/** The command for this page, else the closest parent page's (a run page shows "Backups"). */
function pageName(commands: Command[], pathname: string) {
  const parent = commands
    .filter((c) => c.href !== "/" && pathname.startsWith(`${c.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  return commands.find((c) => c.href === pathname)?.label ?? parent?.label ?? pathname;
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
  /**
   * Below AAL2 (the security gate): nav items show but are locked, and the
   * top bar carries only `status` instead of search, Copilot and account.
   */
  locked?: boolean;
  status?: ReactNode;
  children: ReactNode;
}

/**
 * Sidebar shell: skip link, sidebar (brand, workspace switcher, nav), top bar
 * (page name, ⌘K, account) and one content column capped at 1320px. Below
 * 900px the sidebar becomes a scrollable strip (dt.css). Rendered once by the
 * (app) layout so Copilot keeps its chat across pages; pages add a PageHeader.
 */
export function AppShell({ account, workspace, projects = [], copilot = [], locked, status, children }: AppShellProps) {
  const pathname = usePathname();
  const commands: Command[] = [
    ...GO_TO,
    ...projects.map((p) => ({ group: "Projects", label: p.name, href: `/projects/${p.slug}`, kind: "project" as const })),
  ];
  const [copilotOpen, setCopilotOpen] = useState(false);
  const copilotButton = useRef<HTMLButtonElement>(null);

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
        <WorkspaceSwitcher
          workspace={workspace?.name ?? DEMO_ACCOUNT.workspace}
          plan={workspace?.plan ?? DEMO_ACCOUNT.plan}
          count={workspace?.count ?? DEMO_ACCOUNT.workspaceCount}
        />
        {NAV.map((item) => {
          const active = isActive(pathname, item);
          const Icon = item.icon;
          if (locked) {
            return (
              <span key={item.href} className="ui-nav is-locked" aria-disabled="true">
                <Icon className="dt-icon" aria-hidden />
                <span>{item.label}</span>
                <Lock className="dt-icon" aria-label="Locked" style={{ marginLeft: "auto" }} />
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
              <Icon className="dt-icon" aria-hidden />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="ui-main">
        <header className="ui-top">
          <span className="t-sm c-muted" aria-current="page">
            {pageName(commands, pathname)}
          </span>
          {!locked && <CommandPalette commands={commands} />}
          <span className="ui-grow" />
          {locked ? (
            status
          ) : (
            <>
              <Badge tone="ok">AAL2</Badge>
              <Button
                ref={copilotButton}
                size="sm"
                icon={<Sparkles className="dt-icon" aria-hidden />}
                aria-expanded={copilotOpen}
                aria-controls="copilot"
                onClick={() => (copilotOpen ? closeCopilot() : setCopilotOpen(true))}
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

      {!locked && <CopilotDrawer id="copilot" open={copilotOpen} onClose={closeCopilot} providers={copilot} />}
    </div>
  );
}
