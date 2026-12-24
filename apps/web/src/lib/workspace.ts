import "server-only";

import { cache } from "react";
import prisma from "./db";

/**
 * Everything the Command Center and project pages show, derived from what
 * `dt scan` stored. Values never leave the database here: env cells compare
 * SHA-256 hashes only.
 */

export const ENVS = ["local", "preview", "production"] as const;
export type EnvName = (typeof ENVS)[number];

export type ProjectStatus = "LEAK" | "SHARED HOST" | "DRIFT" | "STALE" | "HEALTHY";
export type Tone = "danger" | "warn" | "ok";

const STATUS_TONE: Record<ProjectStatus, Tone> = {
  LEAK: "danger",
  "SHARED HOST": "danger",
  DRIFT: "warn",
  STALE: "warn",
  HEALTHY: "ok",
};

const DATA_KINDS = new Set(["database", "cache"]);
const STALE_MS = 48 * 3600_000;
const DAY_MS = 24 * 3600_000;

const PROVIDER_NAMES: Record<string, string> = {
  local: "Local folder",
  neon: "Neon Postgres",
  supabase: "Supabase",
  upstash: "Upstash Redis",
  vercel: "Vercel",
  cloudflare: "Cloudflare",
  resend: "Resend",
  s3: "AWS S3",
  google_drive: "Google Drive",
};

export function providerName(provider: string) {
  return PROVIDER_NAMES[provider.toLowerCase()] ?? provider;
}

/** Relative under 24h, then `2026-12-08 14:02 UTC` (copy rules). */
export function formatWhen(date: Date, now = new Date()) {
  const ms = now.getTime() - date.getTime();
  if (ms >= 0 && ms < DAY_MS) {
    const min = Math.floor(ms / 60_000);
    if (min < 1) return "just now";
    if (min < 60) return `${min} min ago`;
    return `${Math.floor(min / 60)} h ago`;
  }
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** First and last 4 hex of the value's SHA-256: tells versions apart, reveals nothing. */
export function fingerprint(valueHash: string) {
  return `${valueHash.slice(0, 4)}…${valueHash.slice(-4)}`;
}

export interface EnvRow {
  key: string;
  /** Whether the key has a value in each env. */
  has: Record<EnvName, boolean>;
  example: boolean;
  status: "same" | "differs" | "missing";
}

export interface BackupRun {
  id: string;
  resource: string;
  at: string;
  /** One entry per upload target of the newest run. */
  targets: { target: string; status: string }[];
  sha: string;
  bytes: number;
}

async function queryProjects(workspaceId: string) {
  return prisma.project.findMany({
    where: { workspaceId, archivedAt: null },
    orderBy: { name: "asc" },
    include: {
      environments: { include: { secrets: { select: { key: true, valueHash: true } } } },
      resourceLinks: { include: { resource: true } },
      backupJobs: {
        include: {
          resource: true,
          // Prisma applies this take after reading every run, so read only small columns: never log or tables.
          runs: {
            where: { status: { not: "RUNNING" } },
            orderBy: { startedAt: "desc" },
            take: 10,
            select: {
              id: true,
              status: true,
              startedAt: true,
              plaintextSha256: true,
              bytes: true,
              snapshots: { select: { target: true, status: true, createdAt: true } },
            },
          },
        },
      },
    },
  });
}
type ProjectRow = Awaited<ReturnType<typeof queryProjects>>[number];

function envMatrix(environments: ProjectRow["environments"]) {
  const byEnv = new Map(environments.map((e) => [e.name, new Map(e.secrets.map((s) => [s.key, s.valueHash]))]));
  // Only envs that were scanned count towards drift; an env never scanned isn't "missing" keys.
  const scanned = ENVS.filter((n) => (byEnv.get(n)?.size ?? 0) > 0);
  const keys = [...new Set(environments.flatMap((e) => e.secrets.map((s) => s.key)))].sort();

  const rows: EnvRow[] = keys.map((key) => {
    const hashes = scanned.map((n) => byEnv.get(n)?.get(key));
    const status =
      scanned.length === 0 || hashes.some((h) => !h) ? "missing"
      : new Set(hashes).size > 1 ? "differs"
      : "same";
    return {
      key,
      has: { local: !!byEnv.get("local")?.has(key), preview: !!byEnv.get("preview")?.has(key), production: !!byEnv.get("production")?.has(key) },
      example: !!byEnv.get("example")?.has(key),
      status,
    };
  });
  return { rows, scanned };
}

function backupState(jobs: ProjectRow["backupJobs"], now: Date) {
  const runs = jobs.flatMap((j) => j.runs).sort((a, b) => +b.startedAt - +a.startedAt);
  const latest = runs[0];
  // A run that reached at least one destination counts as a backup.
  const recentGood = runs.some((r) => r.status !== "FAILED" && now.getTime() - r.startedAt.getTime() < STALE_MS);
  return {
    last: latest ? { when: formatWhen(latest.startedAt, now), failed: latest.status !== "OK" } : null,
    lastGood: runs.find((r) => r.status !== "FAILED")?.startedAt ?? null,
    stale: jobs.length > 0 && !recentGood,
    // The newest run of each database.
    runs: jobs.flatMap((j): BackupRun[] => {
      const r = j.runs[0];
      if (!r) return [];
      return [{
        id: r.id,
        resource: j.resource.name,
        at: formatWhen(r.startedAt, now),
        targets: r.snapshots.map((s) => ({ target: providerName(s.target), status: s.status })),
        sha: r.plaintextSha256 ? fingerprint(r.plaintextSha256) : "—",
        bytes: r.bytes ?? 0,
      }];
    }),
  };
}

/** All of a workspace's projects with their status, plus the cross-project views. A page and the sidebar share one load. */
export const loadWorkspace = cache(async (workspaceId: string) => {
  const now = new Date();
  const rows = await queryProjects(workspaceId);

  // A data host used by two or more projects is a shared host, unless every one of
  // those links was marked intentional (a project that joins later makes it shared again).
  const hostProjects = new Map<string, { names: Set<string>; intentional: boolean }>();
  for (const p of rows) {
    for (const l of p.resourceLinks) {
      if (!DATA_KINDS.has(l.resource.kind)) continue;
      const entry = hostProjects.get(l.resource.host) ?? { names: new Set<string>(), intentional: true };
      entry.names.add(p.name);
      entry.intentional &&= l.sharedIntentional;
      hostProjects.set(l.resource.host, entry);
    }
  }
  const sharedHosts = [...hostProjects]
    .filter(([, h]) => h.names.size > 1 && !h.intentional)
    .map(([host, h]) => ({ host, projects: [...h.names].sort() }));

  const projects = rows.map((p) => {
    const { rows: env, scanned } = envMatrix(p.environments);
    const driftKeys = env.filter((r) => r.status !== "same").map((r) => r.key);
    const resources = [...new Map(p.resourceLinks.map((l) => [l.resource.id, l.resource])).values()];
    const data = resources.filter((r) => DATA_KINDS.has(r.kind));
    const services = resources.filter((r) => !DATA_KINDS.has(r.kind) && r.kind !== "hosting");
    const shared = sharedHosts.filter((s) => s.projects.includes(p.name)).map((s) => s.host);
    const backups = backupState(p.backupJobs, now);

    const status: ProjectStatus =
      !p.envIgnoredInGit ? "LEAK"
      : shared.length ? "SHARED HOST"
      : driftKeys.length ? "DRIFT"
      : backups.stale ? "STALE"
      : "HEALTHY";

    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      hosting: p.hostingPlatform === "unknown" ? "—" : providerName(p.hostingPlatform),
      productionUrl: p.productionUrl,
      databases: [...new Set(data.map((r) => providerName(r.provider)))],
      dataHosts: data.map((r) => ({ name: r.name, host: r.host, status: r.status })),
      services: [...new Set(services.map((r) => providerName(r.provider)))],
      leak: !p.envIgnoredInGit,
      sharedHosts: shared,
      env,
      scanned,
      driftKeys,
      backups,
      status,
      tone: STATUS_TONE[status],
      scannedAt: formatWhen(p.updatedAt, now),
      updatedAt: p.updatedAt,
    };
  });

  const snapshots7d = rows
    .flatMap((p) => p.backupJobs.flatMap((j) => j.runs.flatMap((r) => r.snapshots)))
    .filter((s) => now.getTime() - s.createdAt.getTime() < 7 * DAY_MS);

  const comingUp = rows
    .flatMap((p) => p.resourceLinks.map((l) => ({ ...l.resource, slug: p.slug })))
    .filter((r, i, all) => r.expiresAt && all.findIndex((x) => x.id === r.id) === i)
    .map((r) => ({ id: r.id, name: r.name, slug: r.slug, expiresAt: r.expiresAt!, days: (r.expiresAt!.getTime() - now.getTime()) / DAY_MS }))
    .filter((r) => r.days <= 30)
    .sort((a, b) => a.days - b.days);

  const lastScan = rows.reduce<Date | null>((max, p) => (!max || p.updatedAt > max ? p.updatedAt : max), null);

  return {
    projects,
    sharedHosts,
    databaseCount: new Set(rows.flatMap((p) => p.resourceLinks.filter((l) => DATA_KINDS.has(l.resource.kind)).map((l) => l.resource.id))).size,
    backups7d: {
      total: snapshots7d.length,
      verified: snapshots7d.filter((s) => s.status !== "FAILED").length,
      failed: snapshots7d.filter((s) => s.status === "FAILED").length,
    },
    comingUp,
    lastScan: lastScan && formatWhen(lastScan, now),
  };
});

export type WorkspaceProject = Awaited<ReturnType<typeof loadWorkspace>>["projects"][number];

/** The row the projects tables show. */
export function projectRow(p: WorkspaceProject) {
  return {
    slug: p.slug,
    name: p.name,
    hosting: p.hosting,
    databases: p.databases,
    services: p.services,
    keyCount: p.env.length,
    driftCount: p.driftKeys.length,
    lastBackup: p.backups.last,
    status: p.status,
    tone: p.tone,
  };
}
