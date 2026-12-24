import "server-only";

import { cache } from "react";
import prisma from "./db";
import { providerName } from "./workspace";

/**
 * Costs come from monthly amounts the user enters (no provider APIs yet).
 * A month counts an entry when the entry started on or before that month and
 * wasn't removed before the month began.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthStart(d: Date) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

function addMonths(d: Date, n: number) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
}

/** $1,234 for headlines, $1,234.50 for tables. */
export function formatMoney(cents: number, exact = false) {
  return `$${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: exact ? 2 : 0,
    maximumFractionDigits: exact ? 2 : 0,
  })}`;
}

/** The page and the sidebar's alert count share one read. */
const readCosts = cache((workspaceId: string) =>
  Promise.all([
    prisma.costItem.findMany({
      where: { workspaceId },
      include: { project: { select: { name: true, slug: true } } },
      orderBy: [{ until: { sort: "desc", nulls: "first" } }, { monthlyCents: "desc" }],
    }),
    prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { costBudgetCents: true } }),
    prisma.project.count({ where: { workspaceId, archivedAt: null } }),
  ]),
);

export async function loadCosts(workspaceId: string, now = new Date()) {
  const [items, workspace, projectCount] = await readCosts(workspaceId);

  const current = monthStart(now);
  const inMonth = (month: Date) => items.filter((i) => i.since <= month && (!i.until || i.until > month));
  const total = (month: Date) => inMonth(month).reduce((n, i) => n + i.monthlyCents, 0);

  // Up to 6 months, starting no earlier than the first entry.
  const first = items.reduce<Date | null>((min, i) => (!min || i.since < min ? i.since : min), null);
  const months: { label: string; cents: number; projected: boolean }[] = [];
  for (let k = 5; k >= 0; k--) {
    const m = addMonths(current, -k);
    // No entries: only this month (the page shows a number, not a chart).
    if (first ? m < monthStart(first) : k > 0) continue;
    months.push({ label: MONTHS[m.getUTCMonth()]!, cents: total(m), projected: k === 0 });
  }

  const thisMonth = inMonth(current);
  const projected = total(current);
  const lastMonth = total(addMonths(current, -1));
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const day = now.getUTCDate();

  const group = <K extends string>(key: (i: (typeof items)[number]) => K) => {
    const map = new Map<K, typeof thisMonth>();
    for (const i of thisMonth) map.set(key(i), [...(map.get(key(i)) ?? []), i]);
    return [...map].map(([k, list]) => ({ key: k, list, cents: list.reduce((n, i) => n + i.monthlyCents, 0) })).sort((a, b) => b.cents - a.cents);
  };

  const byProvider = group((i) => i.provider.toLowerCase()).map((g) => ({
    name: providerName(g.list[0]!.provider),
    what: [...new Set(g.list.map((i) => i.label))].join(", "),
    cents: g.cents,
  }));
  const byProject = group((i) => i.project?.slug ?? "").map((g) => ({
    name: g.list[0]!.project?.name ?? "Workspace-wide",
    slug: g.key || null,
    what: [...new Set(g.list.map((i) => `${providerName(i.provider)} ${i.label}`))].join(", "),
    cents: g.cents,
  }));

  return {
    monthName: now.toLocaleString("en-US", { month: "long", timeZone: "UTC" }),
    months,
    projected,
    lastMonth,
    hasLastMonth: months.length > 1,
    monthToDate: Math.round((projected * day) / daysInMonth),
    providerCount: byProvider.length,
    byProvider,
    byProject,
    projectsWithoutCosts: projectCount - byProject.filter((p) => p.slug).length,
    budgetCents: workspace.costBudgetCents,
    entries: items.map((i) => ({
      id: i.id,
      provider: providerName(i.provider),
      label: i.label,
      project: i.project?.name ?? "Workspace-wide",
      monthly: formatMoney(i.monthlyCents, true),
      since: i.since.toISOString().slice(0, 7),
      ended: i.until ? i.until.toISOString().slice(0, 10) : null,
    })),
  };
}

export type CostsSummary = Awaited<ReturnType<typeof loadCosts>>;
