import "server-only";

import { cache } from "react";
import { loadCosts, formatMoney } from "./costs";
import prisma from "./db";
import { needsYou } from "@/components/project-status";
import { formatWhen, loadWorkspace, projectRow } from "./workspace";

/**
 * Alerts are worked out from live data each time they're read (no scheduler).
 * Each has a stable key; rows in dt_alert_event keep snoozes and, once a
 * check stops firing, the Resolved history.
 */

const DAY_MS = 24 * 3600_000;
const KIT_CHECK_DAYS = 90;

export interface Alert {
  key: string;
  /** Badge text: Leak, Shared host, Backup, … */
  kind: string;
  category: "SECURITY" | "BACKUP" | "EXPIRY" | "COST";
  severity: "critical" | "warning" | "info";
  /** The thing it's about: a project, host, token or resource. */
  subject: string;
  title: string;
  why: string;
  cta?: { label: string; href: string };
  /** Upcoming alerts: when it happens. */
  dueAt?: Date;
}

/** Leaks and shared hosts can't be muted. */
export function canSnooze(a: { category: string }) {
  return a.category !== "SECURITY";
}

function dateOnly(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** The person's own tokens and Recovery Kit. The Alerts page and the sidebar count share one read. */
const readOwn = cache((userId: string) =>
  Promise.all([
    prisma.deviceToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { not: null, lte: new Date(Date.now() + 30 * DAY_MS) } },
    }),
    prisma.recoveryKit.findUnique({ where: { userId } }),
  ]),
);

/**
 * Alerts about the workspace's projects and costs have keys starting `ws:<id>:`,
 * so syncing one workspace leaves the others' alone. Token and Recovery Kit
 * alerts are the person's own and show in every workspace.
 */
async function computeAlerts(userId: string, workspaceId: string, now: Date): Promise<Alert[]> {
  const w = `ws:${workspaceId}:`;
  const [ws, costs, [tokens, kit]] = await Promise.all([
    loadWorkspace(workspaceId),
    loadCosts(workspaceId, now),
    readOwn(userId),
  ]);
  const alerts: Alert[] = [];

  for (const p of ws.projects) {
    if (p.leak) {
      alerts.push({
        key: `${w}leak:${p.id}`,
        kind: "Leak",
        category: "SECURITY",
        severity: "critical",
        subject: p.name,
        title: ".env files aren't ignored by git",
        why: "Anything committed from them is in the repo history. Rotate the keys, then clean the history.",
        cta: { label: "Respond", href: `/projects/${p.slug}/leak-response` },
      });
    }
    const run = p.backups.runs[0];
    if (p.backups.last?.failed) {
      alerts.push({
        key: `${w}backup:${p.id}`,
        kind: "Backup",
        category: "BACKUP",
        severity: "critical",
        subject: p.name,
        title: "Last backup didn't finish",
        why: `The run ${p.backups.last.when} failed or missed a destination. Earlier good backups stay restorable.`,
        cta: run ? { label: "View run", href: `/backups/runs/${run.id}` } : undefined,
      });
    } else if (p.backups.stale) {
      alerts.push({
        key: `${w}stale:${p.id}`,
        kind: "Backup",
        category: "BACKUP",
        severity: "warning",
        subject: p.name,
        title: "No backup in the last 48 hours",
        why: "No schedule is set, so backups only run when you start them.",
        cta: { label: "Open backups", href: "/backups" },
      });
    }
  }

  for (const s of ws.sharedHosts) {
    alerts.push({
      key: `${w}shared:${s.host}`,
      kind: "Shared host",
      category: "SECURITY",
      severity: "critical",
      subject: s.host,
      title: `Used by ${s.projects.join(" and ")}`,
      why: "A migration in one can break the other.",
      cta: { label: "Open graph", href: `/graph?host=${encodeURIComponent(s.host)}` },
    });
  }

  if (costs.budgetCents !== null && costs.projected > costs.budgetCents) {
    alerts.push({
      key: `${w}budget`,
      kind: "Budget",
      category: "COST",
      severity: "warning",
      subject: "Costs",
      title: `${costs.monthName} is projected at ${formatMoney(costs.projected)}`,
      why: `That's over your ${formatMoney(costs.budgetCents)} budget.`,
      cta: { label: "Open costs", href: "/costs" },
    });
  }

  if (!kit?.confirmedAt) {
    alerts.push({
      key: "kit",
      kind: "Recovery Kit",
      category: "BACKUP",
      severity: "warning",
      subject: "Backups",
      title: kit ? "Recovery Kit not confirmed" : "No Recovery Kit yet",
      why: "Without a confirmed kit you can't be sure you could open backups without your account.",
      cta: { label: kit ? "Make a new kit" : "Create kit", href: "/backups/recovery-kit" },
    });
  }

  // Upcoming: things that happen within 30 days.
  for (const r of ws.comingUp) {
    alerts.push({
      key: `${w}expiry:${r.id}`,
      kind: "Renewal",
      category: "EXPIRY",
      severity: r.days <= 7 ? "critical" : "warning",
      subject: r.name,
      title: `Expires ${dateOnly(r.expiresAt)}`,
      why: "Renew it, or turn off auto-renew at the provider if you don't need it.",
      cta: { label: "Open project", href: `/projects/${r.slug}` },
      dueAt: r.expiresAt,
    });
  }
  for (const t of tokens) {
    alerts.push({
      key: `token:${t.id}`,
      kind: "Token",
      category: "EXPIRY",
      severity: "info",
      subject: t.label,
      title: `${t.kind} token expires ${dateOnly(t.expiresAt!)}`,
      why: t.lastUsedAt ? `Last used ${formatWhen(t.lastUsedAt, now)}; it stops working on that date.` : "It stops working on that date.",
      dueAt: t.expiresAt!,
    });
  }
  if (kit?.confirmedAt) {
    const due = new Date(kit.confirmedAt.getTime() + KIT_CHECK_DAYS * DAY_MS);
    if (due.getTime() - now.getTime() <= 14 * DAY_MS) {
      alerts.push({
        key: "kit-check",
        kind: "Recovery Kit",
        category: "BACKUP",
        severity: "info",
        subject: kit.kitId,
        title: `Check your Recovery Kit by ${dateOnly(due)}`,
        why: "Make sure the printed or saved words are still where you left them.",
        cta: { label: "Open kit", href: "/backups/recovery-kit" },
        dueAt: due,
      });
    }
  }
  return alerts;
}

/** How many things need someone, by the page that deals with them. Only reads; the Alerts page keeps the history. */
export async function countOpen(userId: string, workspaceId: string, now = new Date()): Promise<Record<string, number>> {
  const [current, muted, ws] = await Promise.all([
    computeAlerts(userId, workspaceId, now),
    prisma.alertEvent.findMany({ where: { userId, snoozedUntil: { gt: now } }, select: { key: true } }),
    loadWorkspace(workspaceId),
  ]);
  const quiet = new Set(muted.map((m) => m.key));
  const active = current.filter((a) => !a.dueAt && !(canSnooze(a) && quiet.has(a.key)));
  const inCategory = (c: Alert["category"]) => active.filter((a) => a.category === c).length;
  return {
    "/alerts": active.length,
    "/projects": ws.projects.map(projectRow).filter(needsYou).length,
    "/backups": inCategory("BACKUP"),
    "/costs": inCategory("COST"),
  };
}

/** Works out the current alerts, stores them, resolves the ones that stopped. */
export async function syncAlerts(userId: string, workspaceId: string, now = new Date()) {
  const current = await computeAlerts(userId, workspaceId, now);
  const here = { userId, OR: [{ key: { startsWith: `ws:${workspaceId}:` } }, { NOT: { key: { startsWith: "ws:" } } }] };
  const stored = await prisma.alertEvent.findMany({ where: here });
  const keys = new Set(current.map((a) => a.key));
  const before = new Map(stored.map((r) => [r.key, r]));
  // Opened by this sync (new, or back after being resolved): what a push is about.
  const fresh = current.filter((a) => !a.dueAt && (!before.has(a.key) || before.get(a.key)!.resolvedAt));

  // Only what's new, back, or worded differently: most syncs write nothing.
  const changed = current.filter((a) => {
    const r = before.get(a.key);
    return !r || r.resolvedAt || r.severity !== a.severity || r.category !== a.category || r.title !== a.title || r.message !== a.why;
  });
  for (const a of changed) {
    const data = { severity: a.severity, category: a.category, title: a.title, message: a.why, resolvedAt: null };
    await prisma.alertEvent.upsert({
      where: { userId_key: { userId, key: a.key } },
      create: { userId, key: a.key, ...data },
      update: data,
    });
  }
  const gone = stored.filter((s) => !keys.has(s.key) && !s.resolvedAt);
  if (gone.length) {
    await prisma.alertEvent.updateMany({ where: { id: { in: gone.map((g) => g.id) } }, data: { resolvedAt: now, snoozedUntil: null } });
  }

  const rows = changed.length || gone.length ? new Map((await prisma.alertEvent.findMany({ where: here })).map((r) => [r.key, r])) : before;
  const snoozed = (a: Alert) => {
    const until = rows.get(a.key)?.snoozedUntil;
    return !!until && until > now && canSnooze(a);
  };
  const open = current.filter((a) => !snoozed(a));
  const order = { critical: 0, warning: 1, info: 2 };

  return {
    checkedAt: now,
    fresh: fresh.filter((a) => !snoozed(a)),
    active: open.filter((a) => !a.dueAt).sort((a, b) => order[a.severity] - order[b.severity]),
    upcoming: open.filter((a) => a.dueAt).sort((a, b) => +a.dueAt! - +b.dueAt!),
    snoozed: current.filter(snoozed).map((a) => ({ ...a, until: rows.get(a.key)!.snoozedUntil! })),
    resolved: [...rows.values()]
      .filter((r) => r.resolvedAt && now.getTime() - r.resolvedAt.getTime() < 30 * DAY_MS)
      .sort((a, b) => +b.resolvedAt! - +a.resolvedAt!)
      .map((r) => ({ key: r.key, category: r.category, title: r.title, why: r.message, resolvedAt: r.resolvedAt! })),
  };
}
