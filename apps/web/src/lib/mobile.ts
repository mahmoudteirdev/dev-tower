import "server-only";

import { needsYou, STATUS_WORD, stripTone } from "@/components/project-status";
import { syncAlerts } from "./alerts";
import prisma from "./db";
import { atLeast, loadMemberships } from "./members";
import { readPrefs } from "./push";
import { verifyDeviceBearerToken } from "./security-gate";
import { formatWhen, loadWorkspace, projectRow, type WorkspaceProject } from "./workspace";

/**
 * What the paired phone reads. It has a MOBILE device token, not a session, and
 * shows the person's Personal workspace (the web's default; phones have no picker).
 */
export async function requireMobile(request: Request) {
  const token = await verifyDeviceBearerToken(request.headers.get("authorization"), "MOBILE");
  const m = (await loadMemberships(token.user.id))[0]!;
  const ws = m.workspace;
  return { token, user: token.user, workspace: { id: m.workspaceId, name: ws.name, role: m.role, kind: ws.kind, ownerId: ws.ownerId, owner: ws.owner } };
}

const DAY_MS = 86_400_000;

/** "now", "12 min", "7 h", "2 d". */
function age(d: Date, now: Date) {
  const min = Math.floor((now.getTime() - d.getTime()) / 60_000);
  if (min < 1) return "now";
  if (min < 60) return `${min} min`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h`;
  return `${Math.floor(min / (24 * 60))} d`;
}

/** "5 days", "19 hours" or "Expired", with a tone: 7 days or less danger, 14 or less warn. */
function due(days: number) {
  const label = days < 0 ? "Expired" : days < 1 ? plural(Math.max(1, Math.round(days * 24)), "hour") : plural(Math.floor(days), "day");
  return { label, tone: days <= 7 ? "danger" : days <= 14 ? "warn" : "muted" };
}

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

type PulseAlert = {
  id: string;
  critical: boolean;
  tone: "danger" | "warn";
  title: string;
  body: string;
  detail: string;
  /** Where the web handles it (the phone's own screens for these come later). */
  webPath: string;
  action: string;
};

/** Pulse: the Command Center's risks, coming-up list and last backup. Never values. */
export async function pulse(workspaceId: string, role: string) {
  const now = new Date();
  const ws = await loadWorkspace(workspaceId);
  const viewer = !atLeast(role, "DEVELOPER");
  const { projects } = ws;

  const alerts: PulseAlert[] = [
    ...projects.filter((p) => p.leak).map((p) => ({
      id: `leak:${p.slug}`,
      critical: true,
      tone: "danger" as const,
      title: p.name,
      body: ".env isn't in .gitignore",
      detail: "Add it to .gitignore before your next commit. If it was already pushed, treat its keys as public and rotate them.",
      webPath: `/projects/${p.slug}/leak-response`,
      action: "Start leak response",
    })),
    ...ws.sharedHosts.map((s) => ({
      id: `host:${s.host}`,
      critical: true,
      tone: "danger" as const,
      title: s.projects.join(" and "),
      body: `Share the database host ${s.host}`,
      detail: "A leak in one exposes the others.",
      webPath: "/graph",
      action: "Open graph on the web",
    })),
    ...projects.filter((p) => p.backups.last?.failed || p.backups.stale).map((p) => ({
      id: `backup:${p.slug}`,
      critical: !!p.backups.last?.failed,
      tone: (p.backups.last?.failed ? "danger" : "warn") as PulseAlert["tone"],
      title: p.name,
      body: p.backups.last?.failed ? `The last backup failed (${p.backups.last.when})` : "No backup in the last 48 hours",
      detail: p.backups.last?.failed
        ? "The last backup didn't reach every destination. Open it to see why, and retry."
        : "No backup reached a destination in the last 48 hours.",
      webPath: `/projects/${p.slug}#backups`,
      action: "View details",
    })),
    ...projects.filter((p) => p.driftKeys.length).map((p) => ({
      id: `drift:${p.slug}`,
      critical: false,
      tone: "warn" as const,
      title: p.name,
      body: `${plural(p.driftKeys.length, "key")} ${p.driftKeys.length === 1 ? "differs" : "differ"} between environments`,
      // Client viewers get counts, never key names (as on the web).
      detail: viewer
        ? `${plural(p.driftKeys.length, "key")} ${p.driftKeys.length === 1 ? "isn't" : "aren't"} the same in every environment.`
        : `${p.driftKeys.join(", ")} ${p.driftKeys.length === 1 ? "isn't" : "aren't"} the same in every environment.`,
      webPath: `/projects/${p.slug}#env`,
      action: "Diff on the web",
    })),
  ];

  const issues = projects.filter((p) => needsYou(projectRow(p))).length;
  const lastGood = projects
    .filter((p) => p.backups.lastGood)
    .sort((a, b) => +b.backups.lastGood! - +a.backups.lastGood!)[0];

  return {
    checkedAt: now.toISOString(),
    healthy: { ok: projects.length - issues, total: projects.length, needYou: issues },
    alerts,
    comingUp: ws.comingUp.slice(0, 3).map((c) => ({ id: c.id, name: c.name, project: c.slug, ...due(c.days) })),
    lastBackup: lastGood ? { project: lastGood.name, when: formatWhen(lastGood.backups.lastGood!, now) } : null,
  };
}

/** Alerts: Upcoming, Active and Resolved, as on the web Alerts page. */
export async function alerts(userId: string, workspaceId: string) {
  const now = new Date();
  const { active, upcoming, resolved } = await syncAlerts(userId, workspaceId, now);
  const opened = new Map(
    (await prisma.alertEvent.findMany({ where: { userId, key: { in: active.map((a) => a.key) } }, select: { key: true, createdAt: true } })).map((r) => [
      r.key,
      r.createdAt,
    ]),
  );
  const tone = (s: string) => (s === "critical" ? "danger" : s === "warning" ? "warn" : "muted");
  return {
    checkedAt: now.toISOString(),
    upcoming: upcoming.map((a) => {
      const d = due((a.dueAt!.getTime() - now.getTime()) / DAY_MS);
      return { key: a.key, when: d.label, tone: d.tone, title: a.subject || a.kind, body: a.subject ? `${a.kind}: ${a.title}` : a.title };
    }),
    active: active.map((a) => ({
      key: a.key,
      when: age(opened.get(a.key) ?? now, now),
      tone: tone(a.severity),
      title: a.subject || a.kind,
      body: a.subject ? `${a.kind}: ${a.title}` : a.title,
    })),
    resolved: resolved.map((r) => ({
      key: r.key,
      when: r.resolvedAt.toISOString().slice(5, 10).replace("-", "/"),
      tone: "ok",
      title: r.title,
      body: `Resolved ${formatWhen(r.resolvedAt, now)}`,
    })),
  };
}

function chain(p: WorkspaceProject) {
  const parts = [p.hosting === "—" ? null : p.hosting, p.databases.join(", ") || null].filter(Boolean);
  return parts.join(" → ") || "Nothing linked yet";
}

/** Projects: one row each, with what the open strip shows. The words and tones are the web's. */
export async function projects(workspaceId: string) {
  const ws = await loadWorkspace(workspaceId);
  return {
    checkedAt: new Date().toISOString(),
    projects: ws.projects.map((p) => ({
      slug: p.slug,
      name: p.name,
      chain: chain(p),
      status: p.status === "HEALTHY" && p.backups.last?.failed ? "Backup failed" : STATUS_WORD[p.status],
      tone: stripTone(projectRow(p)) ?? "ok",
      backup: p.backups.last ? `${p.backups.last.failed ? "Failed" : "Uploaded"} ${p.backups.last.when}` : "None yet",
      drift: p.driftKeys.length ? plural(p.driftKeys.length, "key") : "None",
    })),
  };
}

/** Settings: who, this phone, and what it pushes. */
export async function settings(token: Awaited<ReturnType<typeof requireMobile>>["token"]) {
  return {
    user: { name: token.user.name, email: token.user.email },
    device: { label: token.label, pairedAt: token.createdAt.toISOString(), pushRegistered: !!token.pushToken },
    prefs: readPrefs(token.pushPrefs),
  };
}
