import "server-only";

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

async function queryProjects(userId: string) {
  return prisma.project.findMany({
    where: { userId },
    orderBy: { name: "asc" },
    include: {
      environments: { include: { secrets: { select: { key: true, valueHash: true } } } },
      resourceLinks: { include: { resource: true } },
      backupJobs: {
        include: { resource: true, snapshots: { orderBy: { createdAt: "desc" }, take: 10 } },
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

/** Snapshots of one backup run (one per upload target) share its minute. */
function sameMinute(a: Date, b: Date) {
  return Math.floor(+a / 60_000) === Math.floor(+b / 60_000);
}

function backupState(jobs: ProjectRow["backupJobs"], now: Date) {
  const snapshots = jobs.flatMap((j) => j.snapshots).sort((a, b) => +b.createdAt - +a.createdAt);
  const latest = snapshots[0];
  const recentVerified = snapshots.some(
    (s) => s.status === "VERIFIED" && now.getTime() - s.createdAt.getTime() < STALE_MS,
  );
  const runs: BackupRun[] = jobs.flatMap((j) => {
    const newest = j.snapshots[0];
    if (!newest) return [];
    const run = j.snapshots.filter((s) => sameMinute(s.createdAt, newest.createdAt));
    return [{
      id: j.id,
      resource: j.resource.name,
      at: formatWhen(newest.createdAt, now),
      targets: run.map((s) => ({ target: providerName(s.target), status: s.status })),
      sha: fingerprint(newest.plaintextSha256),
      bytes: newest.encryptedBytes,
    }];
  });
  return {
    // The newest run failed if any of its uploads (same minute) failed.
    last: latest
      ? {
          when: formatWhen(latest.createdAt, now),
          failed: snapshots.some((s) => s.status === "FAILED" && sameMinute(s.createdAt, latest.createdAt)),
        }
      : null,
    stale: jobs.length > 0 && !recentVerified,
    runs,
  };
}

/** All of a user's projects with their status, plus the cross-project views. */
export async function loadWorkspace(userId: string) {
  const now = new Date();
  const rows = await queryProjects(userId);

  // A data host used by two or more projects is a shared host.
  const hostProjects = new Map<string, Set<string>>();
  for (const p of rows) {
    for (const l of p.resourceLinks) {
      if (!DATA_KINDS.has(l.resource.kind)) continue;
      const set = hostProjects.get(l.resource.host) ?? new Set();
      set.add(p.name);
      hostProjects.set(l.resource.host, set);
    }
  }
  const sharedHosts = [...hostProjects]
    .filter(([, names]) => names.size > 1)
    .map(([host, names]) => ({ host, projects: [...names].sort() }));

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
    .flatMap((p) => p.backupJobs.flatMap((j) => j.snapshots))
    .filter((s) => now.getTime() - s.createdAt.getTime() < 7 * DAY_MS);

  const comingUp = rows
    .flatMap((p) => p.resourceLinks.map((l) => l.resource))
    .filter((r, i, all) => r.expiresAt && all.findIndex((x) => x.id === r.id) === i)
    .map((r) => ({ id: r.id, name: r.name, days: (r.expiresAt!.getTime() - now.getTime()) / DAY_MS }))
    .filter((r) => r.days <= 30)
    .sort((a, b) => a.days - b.days);

  const lastScan = rows.reduce<Date | null>((max, p) => (!max || p.updatedAt > max ? p.updatedAt : max), null);

  return {
    projects,
    sharedHosts,
    databaseCount: new Set(rows.flatMap((p) => p.resourceLinks.filter((l) => DATA_KINDS.has(l.resource.kind)).map((l) => l.resource.id))).size,
    backups7d: {
      total: snapshots7d.length,
      verified: snapshots7d.filter((s) => s.status === "VERIFIED").length,
      failed: snapshots7d.filter((s) => s.status === "FAILED").length,
    },
    comingUp,
    lastScan: lastScan && formatWhen(lastScan, now),
  };
}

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
