import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  HardDriveDownload,
  Lock,
  Network,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import { DEMO_PROJECTS, DEMO_RESOURCES } from "@/lib/mock-workspace";

export default function CommandCenterPage() {
  const sharedNeonProjects = DEMO_PROJECTS.filter((p) => p.resourceIds.includes("res-neon-main"));
  const gitignoreIssues = DEMO_PROJECTS.filter((p) => !p.envIgnoredInGit);
  const failedBackups = DEMO_PROJECTS.filter((p) => p.latestBackup.status === "FAILED");

  return (
    <>
      <PageHeader
        title="Command Center Overview"
        subtitle="Unified topology, encrypted .env vault, and S3 / Google Drive backup health"
      />
      <div className="space-y-6">
        {/* Top KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-[var(--radius-card)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
            <div className="text-xs text-[var(--color-text-secondary)]">Tracked Projects</div>
            <div className="font-mono-tabular mt-1 text-2xl font-semibold">
              {DEMO_PROJECTS.length}
            </div>
            <div className="mt-2 text-xs text-[var(--color-text-muted)]">
              Vercel + Cloudflare Workers
            </div>
          </div>

          <div className="rounded-[var(--radius-card)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
            <div className="text-xs text-[var(--color-text-secondary)]">Linked Data Stores</div>
            <div className="font-mono-tabular mt-1 text-2xl font-semibold text-[var(--color-entity-postgres)]">
              {DEMO_RESOURCES.length}
            </div>
            <div className="mt-2 text-xs text-[var(--color-text-muted)]">
              Neon, Supabase, Upstash Redis
            </div>
          </div>

          <div className="rounded-[var(--radius-card)] border border-[var(--color-status-warning)]/40 bg-[var(--color-bg-surface)] p-4">
            <div className="text-xs text-[var(--color-status-warning)]">Shared DB Alerts</div>
            <div className="font-mono-tabular mt-1 text-2xl font-semibold">
              {sharedNeonProjects.length > 1 ? 1 : 0}
            </div>
            <div className="mt-2 text-xs text-[var(--color-text-secondary)]">
              {sharedNeonProjects.map((p) => p.name).join(" + ")} share Neon host
            </div>
          </div>

          <div className="rounded-[var(--radius-card)] border border-[var(--color-status-healthy)]/40 bg-[var(--color-bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--color-status-healthy)]">
              <span>Security Gate</span>
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="mt-1 text-lg font-semibold">Passkey + 2FA Required</div>
            <div className="mt-2 text-xs text-[var(--color-text-muted)]">
              0 unverified sessions allowed
            </div>
          </div>
        </div>

        {/* Actionable Alerts */}
        <section className="rounded-[var(--radius-card)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Developer Painkiller Radar</h2>
            <Link
              href="/graph"
              className="inline-flex items-center gap-1.5 text-xs text-[var(--color-accent-hover)] hover:underline"
            >
              <Network className="h-3.5 w-3.5" />
              Open Dependency Graph
            </Link>
          </div>

          <div className="space-y-3">
            {sharedNeonProjects.length > 1 && (
              <div className="flex items-start gap-3 rounded-[var(--radius-control)] border border-[var(--color-status-warning)]/40 bg-[var(--color-status-warning)]/10 p-3 text-xs">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-status-warning)]" />
                <div className="flex-1">
                  <div className="font-medium text-[var(--color-text-primary)]">
                    Shared Database Host Detected: ep-calm-shadow.us-east-2.aws.neon.tech
                  </div>
                  <p className="mt-0.5 text-[var(--color-text-secondary)]">
                    Both <code className="font-mono-tabular">mahmoud-dev</code> and{" "}
                    <code className="font-mono-tabular">athar</code> point to the same Neon host in
                    production.
                  </p>
                </div>
              </div>
            )}

            {gitignoreIssues.map((p) => (
              <div
                key={p.id}
                className="flex items-start gap-3 rounded-[var(--radius-control)] border border-[var(--color-status-critical)]/40 bg-[var(--color-status-critical)]/10 p-3 text-xs"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-status-critical)]" />
                <div className="flex-1">
                  <div className="font-medium text-[var(--color-text-primary)]">
                    Gitignore Leak Risk in {p.name}
                  </div>
                  <p className="mt-0.5 text-[var(--color-text-secondary)]">
                    <code className="font-mono-tabular">.env</code> exists on disk without an active{" "}
                    <code className="font-mono-tabular">.env*</code> rule in{" "}
                    <code className="font-mono-tabular">.gitignore</code>.
                  </p>
                </div>
              </div>
            ))}

            {failedBackups.map((p) => (
              <div
                key={p.id}
                className="flex items-start justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--color-status-critical)]/40 bg-[var(--color-bg-elevated)] p-3 text-xs"
              >
                <div className="flex items-start gap-3">
                  <HardDriveDownload className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-status-critical)]" />
                  <div>
                    <div className="font-medium">Backup Failed: {p.name}</div>
                    <p className="mt-0.5 text-[var(--color-text-secondary)]">
                      Target: {p.latestBackup.target} — {p.latestBackup.createdAt}
                    </p>
                  </div>
                </div>
                <Link
                  href="/backups"
                  className="rounded border border-[var(--color-border-strong)] px-2.5 py-1 text-[11px] hover:bg-[var(--color-bg-surface)]"
                >
                  Inspect & Retry
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Projects & Database Links Table */}
        <section className="rounded-[var(--radius-card)] border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] px-5 py-3.5">
            <h2 className="text-sm font-semibold">Projects & Linked Databases</h2>
            <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
              <Lock className="h-3.5 w-3.5" /> Values masked until Passkey + 2FA Step-Up
            </span>
          </div>

          <div className="divide-y divide-[var(--color-border-subtle)]">
            {DEMO_PROJECTS.map((project) => {
              const linked = DEMO_RESOURCES.filter((r) => project.resourceIds.includes(r.id));
              return (
                <div
                  key={project.id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/projects/${project.id}`}
                        className="text-sm font-semibold hover:text-[var(--color-accent-hover)]"
                      >
                        {project.name}
                      </Link>
                      <span className="rounded border border-[var(--color-border-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-secondary)]">
                        {project.framework}
                      </span>
                      <span className="rounded border border-[var(--color-border-subtle)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--color-text-muted)]">
                        {project.hostingPlatform}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {linked.map((res) => (
                        <span
                          key={res.id}
                          className="font-mono-tabular inline-flex items-center gap-1.5 rounded bg-[var(--color-bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--color-text-secondary)]"
                        >
                          <Database className="h-3 w-3 text-[var(--color-entity-postgres)]" />
                          {res.provider}: {res.host}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs">
                    <span className="font-mono-tabular inline-flex items-center gap-1 text-[var(--color-text-secondary)]">
                      {project.latestBackup.status === "VERIFIED" ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-status-healthy)]" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5 text-[var(--color-status-critical)]" />
                      )}
                      {project.latestBackup.target}
                    </span>
                    <span className="font-mono-tabular text-[var(--color-text-muted)]">
                      {project.latencyMs}ms
                    </span>
                    <Link
                      href={`/projects/${project.id}`}
                      className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--color-border-strong)] px-2.5 py-1 text-xs hover:bg-[var(--color-bg-elevated)]"
                    >
                      Workspace
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}
