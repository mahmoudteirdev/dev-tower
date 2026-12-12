"use client";

import {
  Cpu,
  FolderGit2,
  HardDriveDownload,
  LayoutDashboard,
  Network,
  Settings,
  Sparkles,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useRef, useState, type ReactNode } from "react";
import { Badge, Button, WorkspaceSwitcher } from "@/components/ui";
import { DEMO_ACCOUNT, DEMO_PROJECTS } from "@/lib/mock-workspace";
import { CommandPalette, type Command } from "./CommandPalette";
import { CopilotDrawer } from "./CopilotDrawer";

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
  { href: "/settings/security", label: "Settings", icon: Settings, section: "/settings" },
];

const COMMANDS: Command[] = [
  ...[
    ["Command Center", "/"],
    ["Dependency graph", "/graph"],
    ["All projects", "/projects"],
    ["Backups", "/backups"],
    ["Alerts", "/alerts"],
    ["MCP hub", "/mcp"],
    ["Costs", "/costs"],
    ["Security settings", "/settings/security"],
    ["Team & workspaces", "/settings/team"],
    ["Billing", "/settings/billing"],
    ["Account settings", "/settings/account"],
  ].map(([label, href]) => ({ group: "Go to", label: label!, href: href!, kind: "go" as const })),
  ...DEMO_PROJECTS.map((p) => ({
    group: "Projects",
    label: p.name,
    href: `/projects/${p.id}`,
    hint: p.healthStatus,
    kind: "project" as const,
  })),
];

function isActive(pathname: string, item: NavItem) {
  const base = item.section ?? item.href;
  return base === "/" ? pathname === "/" : pathname === base || pathname.startsWith(`${base}/`);
}

export interface Crumb {
  label: string;
  href?: string;
}

export interface AppShellProps {
  title: string;
  subtitle?: ReactNode;
  /** Actions on the right of the page title. */
  actions?: ReactNode;
  /** Defaults to the title alone. */
  breadcrumb?: Crumb[];
  children: ReactNode;
}

/**
 * Sidebar shell: skip link, sidebar (brand, workspace switcher, nav), top bar
 * (breadcrumb, ⌘K, account) and one content column capped at 1320px. Below
 * 900px the sidebar becomes a scrollable strip (dt.css).
 */
export function AppShell({ title, subtitle, actions, breadcrumb, children }: AppShellProps) {
  const pathname = usePathname();
  const [copilotOpen, setCopilotOpen] = useState(false);
  const copilotButton = useRef<HTMLButtonElement>(null);
  const crumbs = breadcrumb ?? [{ label: title }];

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
          workspace={DEMO_ACCOUNT.workspace}
          plan={DEMO_ACCOUNT.plan}
          count={DEMO_ACCOUNT.workspaceCount}
        />
        {NAV.map((item) => {
          const active = isActive(pathname, item);
          const Icon = item.icon;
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
          <nav aria-label="Breadcrumb" className="t-sm c-muted">
            {crumbs.map((c, i) => (
              <Fragment key={`${c.label}-${i}`}>
                {i > 0 && <span aria-hidden> / </span>}
                {c.href ? (
                  <Link href={c.href} className="c-muted">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.label}</span>
                )}
              </Fragment>
            ))}
          </nav>
          <CommandPalette commands={COMMANDS} />
          <span className="ui-grow" />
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
          <Link href="/settings/account" className="ui-avatar" aria-label={`Account: ${DEMO_ACCOUNT.name}`}>
            {DEMO_ACCOUNT.initials}
          </Link>
        </header>

        <main id="main" className="ui-content" tabIndex={-1}>
          <div className="ui-row ui-wrap" style={{ justifyContent: "space-between", gap: 16 }}>
            <div className="ui-col" style={{ gap: 2 }}>
              <h1 className="t-title">{title}</h1>
              {subtitle && <span className="t-sm c-muted">{subtitle}</span>}
            </div>
            {actions && <div className="ui-row ui-wrap">{actions}</div>}
          </div>
          {children}
        </main>
      </div>

      <CopilotDrawer id="copilot" open={copilotOpen} onClose={closeCopilot} />
    </div>
  );
}
